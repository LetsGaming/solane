#ifndef INCLUDE_CELESTIAL
#define INCLUDE_CELESTIAL 1

// Per frame values of the sun and moon: the key light direction and the weights that follow from the sun height and the
// moon phase. Include after settings.glsl.

#include "/include/uniforms.glsl"
#include "/include/math.glsl"
#ifdef LIGHT_FRAME_IN
#include "/include/lighting/frame.glsl"
#endif

#ifndef LOD_PATH
uniform int moonPhase;
#endif

#if DIMENSION == 1 && (END_KEY_LIGHT == 2 || END_HERO_GLOW)
// Unit vector from the camera toward the main island, and the distance to it.
vec3 end_island_dir(out float dist) {
  vec3 v = vec3(0.0, 80.0, 0.0) - cameraPosition;
  dist = length(v);
  return v / max(dist, 1.0);
}
#endif

// Fixed direction of the End key light. END_KEY_LIGHT 2 turns it toward the main island far from the origin.
#define END_KEY_DIR vec3(-0.25, 0.75, 0.62)

vec3 sun_dir_world() {
#ifdef LIGHT_FRAME_IN
  return lf_sun.xyz;
#elif DIMENSION == 0
  return normalize(mat3(gbufferModelViewInverse) * sunPosition);
#elif DIMENSION == 1 && END_KEY_LIGHT == 2
  float idist;
  vec3 idir = end_island_dir(idist);
  return normalize(mix(normalize(END_KEY_DIR), idir, smoothstep(80.0, 250.0, idist)));
#elif DIMENSION == 1 && END_KEY_LIGHT
  return normalize(END_KEY_DIR);
#else
  return normalize(vec3(0.35, 0.8, 0.45));
#endif
}

float day_factor() {
#ifdef LIGHT_FRAME_IN
  return lf_sun.w;
#else
  return smoothstep(DAY_RAMP_LO, DAY_RAMP_HI, sun_dir_world().y);
#endif
}

// Weight of the low sun ground fill: 0 below a sun height of -0.04, 1 from 0.06 to 0.22, 0 from 0.5 up. Zero in rain and
// outside the Overworld, so the fill never changes noon, night or rain.
float lowsun_k() {
#ifdef LIGHT_FRAME_IN
  return lf_light_dir.w;
#elif DIMENSION == 0
  float h = sun_dir_world().y;
  return smoothstep(-0.04, 0.06, h) * (1.0 - smoothstep(0.22, 0.5, h)) * (1.0 - rainStrength);
#else
  return 0.0;
#endif
}

// 1 in deep night, 0 once the sun is clearly up. Always 0 outside the Overworld.
float sky_night_amount() {
#ifdef LIGHT_FRAME_IN
  return lf_light_col.w;
#elif DIMENSION == 0
  return 1.0 - smoothstep(-0.14, 0.10, sun_dir_world().y);
#else
  return 0.0;
#endif
}

// moonPhase 0 is the full moon and 4 the new moon.
float moon_illumination() {
  return 0.5 + 0.5 * cos(float(moonPhase) * 0.78539816);
}

float moon_phase_scale() {
#ifdef LIGHT_FRAME_IN
  return lf_sky_top.w;
#else
  return mix(0.6, 1.0, moon_illumination());
#endif
}

#endif
