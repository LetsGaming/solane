#ifndef INCLUDE_LIGHT_FRAME
#define INCLUDE_LIGHT_FRAME 1

// Values that depend only on uniforms, computed by the vertex stage of the deferred lighting pass. LIGHT_FRAME_IN makes
// the fragment stage of that pass read them in place of the functions that compute them.
#ifdef STAGE_VERTEX
#define LIGHT_FRAME_IO flat out vec4
#else
#define LIGHT_FRAME_IO flat in vec4
#endif

LIGHT_FRAME_IO lf_sun;        // xyz sun_dir_world, w day_factor
LIGHT_FRAME_IO lf_light_dir;  // xyz light_direction, w lowsun_k
LIGHT_FRAME_IO lf_light_col;  // xyz light_color, w sky_night_amount
LIGHT_FRAME_IO lf_sky_top;    // xyz sky_radiance straight up, w moon_phase_scale
LIGHT_FRAME_IO lf_sky_side;   // xyz sky_radiance toward +z, w SKY_WARM
#if DIMENSION == 0
LIGHT_FRAME_IO lf_zen;        // xyz SKY_ZEN, w SKY_DAY
LIGHT_FRAME_IO lf_hor;        // xyz SKY_HOR, w SKY_TW
LIGHT_FRAME_IO lf_cool;       // xyz SKY_COOL, w SKY_NIGHT_GAIN
#endif

#endif
