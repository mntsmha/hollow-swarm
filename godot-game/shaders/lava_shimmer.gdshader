shader_type canvas_item;

uniform float speed : hint_range(0.2, 4.0) = 1.35;
uniform float wave_strength : hint_range(0.0, 0.08) = 0.025;
uniform float is_venom : hint_range(0.0, 1.0) = 0.0;

void fragment() {
	vec2 uv = UV;
	float t = TIME * speed;

	// Lightweight mobile-friendly GLES3 thermal wave shimmer
	vec2 wobble = vec2(
		sin(uv.y * 12.0 + t * 1.6) * cos(uv.x * 7.0 - t * 1.1),
		cos(uv.x * 11.0 - t * 1.4) * sin(uv.y * 8.0 + t * 0.9)
	) * wave_strength;

	vec2 p = uv + wobble;
	float flow_a = sin(p.x * 9.0 + t * 1.4) * cos(p.y * 8.0 - t * 1.1);
	float flow_b = sin((p.x + p.y) * 14.0 - t * 2.1);
	float heat = clamp(0.5 + 0.32 * flow_a + 0.22 * flow_b, 0.0, 1.0);

	// Radial boost toward pool center
	float center_dist = length((uv - vec2(0.5)) * 2.0);
	float core = clamp(1.0 - center_dist * 0.72, 0.0, 1.0);
	float band = clamp(heat * 0.65 + core * 0.52, 0.0, 1.0);

	// Flat cel-stepped cartoon bands (zero muddy gradients, zero neon bloom)
	vec3 lava_deep = vec3(0.54, 0.14, 0.07);
	vec3 lava_mid = vec3(0.84, 0.30, 0.10);
	vec3 lava_hot = vec3(0.96, 0.55, 0.15);
	vec3 lava_bright = vec3(1.0, 0.76, 0.28);

	vec3 venom_deep = vec3(0.11, 0.31, 0.15);
	vec3 venom_mid = vec3(0.22, 0.55, 0.25);
	vec3 venom_hot = vec3(0.42, 0.77, 0.30);
	vec3 venom_bright = vec3(0.64, 0.91, 0.38);

	vec3 c_deep = mix(lava_deep, venom_deep, is_venom);
	vec3 c_mid = mix(lava_mid, venom_mid, is_venom);
	vec3 c_hot = mix(lava_hot, venom_hot, is_venom);
	vec3 c_bright = mix(lava_bright, venom_bright, is_venom);

	vec3 col = c_deep;
	if (band > 0.34) {
		col = c_mid;
	}
	if (band > 0.58) {
		col = c_hot;
	}
	if (band > 0.78) {
		col = c_bright;
	}

	COLOR = vec4(col, COLOR.a);
}
