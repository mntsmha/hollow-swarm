shader_type canvas_item;

uniform vec4 outline_color : source_color = vec4(0.95, 0.80, 0.35, 1.0);
uniform float outline_width : hint_range(0.0, 6.0) = 3.2;
uniform float flash_amount : hint_range(0.0, 1.0) = 0.0;
uniform float mix_amount : hint_range(0.0, 1.0) = 0.48;
uniform float pulse_speed : hint_range(0.0, 10.0) = 3.5;

void fragment() {
	vec4 tex = texture(TEXTURE, UV) * COLOR;
	vec2 px = TEXTURE_PIXEL_SIZE * outline_width;

	float max_a = 0.0;
	max_a = max(max_a, texture(TEXTURE, UV + vec2(px.x, 0.0)).a);
	max_a = max(max_a, texture(TEXTURE, UV + vec2(-px.x, 0.0)).a);
	max_a = max(max_a, texture(TEXTURE, UV + vec2(0.0, px.y)).a);
	max_a = max(max_a, texture(TEXTURE, UV + vec2(0.0, -px.y)).a);
	max_a = max(max_a, texture(TEXTURE, UV + vec2(px.x, px.y) * 0.72).a);
	max_a = max(max_a, texture(TEXTURE, UV + vec2(-px.x, px.y) * 0.72).a);
	max_a = max(max_a, texture(TEXTURE, UV + vec2(px.x, -px.y) * 0.72).a);
	max_a = max(max_a, texture(TEXTURE, UV + vec2(-px.x, -px.y) * 0.72).a);

	float pulse = 0.82 + 0.18 * sin(TIME * pulse_speed);
	float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
	float ink_preserve = smoothstep(0.07, 0.24, lum);
	float eff_flash = clamp(flash_amount, 0.0, 1.0) * mix_amount;

	if (tex.a < 0.15 && max_a > 0.25) {
		vec3 edge = mix(outline_color.rgb * pulse, vec3(1.0), eff_flash * 0.65);
		COLOR = vec4(edge, outline_color.a);
	} else {
		vec3 body = mix(tex.rgb, vec3(1.0), eff_flash * ink_preserve);
		COLOR = vec4(body, tex.a);
	}
}
