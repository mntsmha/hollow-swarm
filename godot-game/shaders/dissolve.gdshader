shader_type canvas_item;

uniform float dissolve_amount : hint_range(0.0, 1.0) = 0.0;
uniform vec4 edge_color : source_color = vec4(0.95, 0.82, 0.45, 1.0);
uniform float edge_width : hint_range(0.01, 0.25) = 0.09;
uniform float cell_scale : hint_range(6.0, 48.0) = 18.0;

float hash21(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

void fragment() {
	vec4 tex = texture(TEXTURE, UV) * COLOR;
	if (tex.a <= 0.01) {
		discard;
	}
	// Chunky cartoon cellular dissolve pattern (GLES3 mobile friendly)
	vec2 cell = floor(UV * cell_scale);
	float n = hash21(cell);
	float cutoff = dissolve_amount * 1.12;
	if (n < cutoff - edge_width) {
		discard;
	}
	float edge_mask = step(n, cutoff) * step(0.001, dissolve_amount);
	vec3 col = mix(tex.rgb, edge_color.rgb, edge_mask);
	COLOR = vec4(col, tex.a);
}
