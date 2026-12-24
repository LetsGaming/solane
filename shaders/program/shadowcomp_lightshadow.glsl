#include "/settings.glsl"
#include "/include/uniforms.glsl"
#include "/include/lighting/lightfield.glsl"
#include "/include/lighting/lightshadow.glsl"

layout(local_size_x = 8, local_size_y = 8, local_size_z = 8) in;

#ifdef LS_ACTIVE

layout(rgba8) uniform readonly image3D lightfield;
layout(r8ui) uniform readonly uimage3D lightvoxel;
layout(rgba8) uniform image3D lightvis;

const ivec3 LS_DIRS[6] = ivec3[6](ivec3(1, 0, 0), ivec3(-1, 0, 0), ivec3(0, 1, 0), ivec3(0, -1, 0),
                                  ivec3(0, 0, 1), ivec3(0, 0, -1));

ivec3 ls_origin;

// The sources of this voxel: offset to the source in xyz, length of the air path to it in w.
ivec4 ls_cand[7];
int ls_count = 0;

uint ls_code(ivec3 w) {
  return imageLoad(lightvoxel, lf_index(ls_origin + w)).r;
}

// rgb of lightvis: 5 bits per axis of the offset (16 = zero, 0 = no source) and 4 bits of path length in the high bits of
// r and g. A cleared image reads as no source.
vec3 ls_pack(ivec4 s) {
  return vec3(ivec3((s.x + 16) | ((s.w & 7) << 5), (s.y + 16) | ((s.w >> 3) << 5), s.z + 16)) / 255.0;
}

bool ls_unpack(vec3 rgb, out ivec4 s) {
  ivec3 b = ivec3(rgb * 255.0 + 0.5);
  ivec3 o = b & 31;
  s = ivec4(o - 16, (b.x >> 5) | ((b.y >> 5) << 3));
  return all(greaterThan(o, ivec3(0)));
}

void ls_add(ivec4 s) {
  for (int i = 0; i < ls_count; i++) {
    if (ls_cand[i].xyz == s.xyz) {
      ls_cand[i].w = min(ls_cand[i].w, s.w);
      return;
    }
  }
  ls_cand[ls_count++] = s;
}

// True when an opaque voxel lies between the cells a and b, both ends excluded. Visits every cell the straight line between
// the two centers crosses, in integers: axis j crosses its next boundary at (2 k[j] + 1) / (2 n[j]) of the line.
bool ls_blocked(ivec3 a, ivec3 b) {
  ivec3 n = abs(b - a);
  ivec3 dir = sign(b - a);
  ivec3 k = ivec3(0);
  ivec3 c = a;
  int total = n.x + n.y + n.z;
  for (int i = 1; i < total; i++) {
    int ax = -1;
    for (int j = 0; j < 3; j++) {
      if (k[j] < n[j] && (ax < 0 || (2 * k[j] + 1) * n[ax] < (2 * k[ax] + 1) * n[j])) {
        ax = j;
      }
    }
    k[ax]++;
    c[ax] += dir[ax];
    if (ls_code(c) == LF_VOXEL_OPAQUE) {
      return true;
    }
  }
  return false;
}

// A source that sits flush in a surface emits from its open faces, so a line to one of them also counts. The line to its
// center would run through the surface itself.
bool ls_visible(ivec3 w, ivec3 src) {
  if (!ls_blocked(w, src)) {
    return true;
  }
  int solid = 0;
  for (int i = 0; i < 6; i++) {
    ivec3 c = src + LS_DIRS[i];
    if (!lf_outside(c) && ls_code(c) != 0u) {
      solid++;
    }
  }
  if (solid < LS_EMBEDDED) {
    return false;
  }
  ivec3 toward = sign(w - src);
  for (int j = 0; j < 3; j++) {
    ivec3 c = src;
    c[j] += toward[j];
    if (toward[j] != 0 && ls_code(c) != LF_VOXEL_OPAQUE && !ls_blocked(w, c)) {
      return true;
    }
  }
  return false;
}

void main() {
  ivec3 g = ivec3(gl_GlobalInvocationID);
  ivec3 cf = ivec3(floor(cameraPosition));
  int parity = frameCounter & 1;
  int sx = (parity + cf.x + cf.y + cf.z + g.y + g.z) & 1;
  ivec3 w = ivec3(2 * g.x + sx, g.y, g.z);
  ls_origin = lf_origin(cf);
  ivec3 idx = lf_index(ls_origin + w);

  uint code = ls_code(w);
  if (code == LF_VOXEL_OPAQUE) {
    imageStore(lightvis, idx, vec4(0.0));
    return;
  }
  if (imageLoad(lightfield, idx).a <= 0.0) {
    imageStore(lightvis, idx, vec4(0.0, 0.0, 0.0, 1.0));
    return;
  }

  // The red-black update makes every neighbor the other parity, so its source is stable while this pass reads it.
  if (code != 0u) {
    ls_add(ivec4(0));
  }
  for (int i = 0; i < 6; i++) {
    ivec3 nw = w + LS_DIRS[i];
    ivec4 s;
    if (!lf_outside(nw) && ls_unpack(imageLoad(lightvis, lf_index(ls_origin + nw)).rgb, s) && s.w < 15) {
      ls_add(ivec4(s.xyz + LS_DIRS[i], s.w + 1));
    }
  }

  float dec = floor(255.0 / float(COLORED_LIGHT_RANGE) + 0.5) / 255.0;
  float seen = -100.0;
  float hidden = -100.0;
  int hidden_path = 0;
  float best = -100.0;
  ivec4 keep = ivec4(0);
  bool found = false;
  for (int i = 0; i < ls_count; i++) {
    ivec4 s = ls_cand[i];
    ivec3 src = w + s.xyz;
    if (lf_outside(src)) {
      continue;
    }
    uint sc = ls_code(src);
    if (sc == 0u || sc == LF_VOXEL_OPAQUE) {
      continue;
    }
    vec3 hue;
    float level;
    lf_emitter(sc, hue, level);
    float l = level / dec - float(s.w);
    if (l <= 0.0) {
      continue;
    }
    bool vis = s.w >= LS_FADE_END || ls_visible(w, src);
    if (vis) {
      seen = max(seen, l);
    } else if (l > hidden) {
      hidden = l;
      hidden_path = s.w;
    }
    // Forward a visible source over a hidden one unless the hidden one is stronger by the full shadow gap.
    float score = vis ? l + LS_GAP_HI : l;
    if (score > best) {
      best = score;
      keep = s;
      found = true;
    }
  }

  float gap = clamp((hidden - seen - LS_GAP_LO) / (LS_GAP_HI - LS_GAP_LO), 0.0, 1.0);
  float near = clamp(float(LS_FADE_END - hidden_path) / float(LS_FADE_END - LS_FADE_START), 0.0, 1.0);
  float factor = 1.0 - LS_SHADOW_DEPTH * gap * near;
  imageStore(lightvis, idx, vec4(found ? ls_pack(keep) : vec3(0.0), factor));
}

#else

void main() {
}

#endif
