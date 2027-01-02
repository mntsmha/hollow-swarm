shader_type canvas_item;

uniform vec4 outline_color : source_color = vec4(0.95, 0.80, 0.35, 1.0);
uniform float outline_width : hint_range(0.0, 6.0) = 3.2;
uniform float flash_amount : hint_range(0.0, 1.0) = 0.0;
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
	if (tex.a < 0.15 && max_a > 0.25) {
		vec3 edge = mix(outline_color.rgb * pulse, vec3(1.0), flash_amount);
		COLOR = vec4(edge, outline_color.a);
	} else {
		vec3 body = mix(tex.rgb, vec3(1.0), flash_amount);
		COLOR = vec4(body, tex.a);
	}
}
