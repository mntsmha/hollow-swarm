shader_type canvas_item;

uniform float flash_amount : hint_range(0.0, 1.0) = 0.0;
uniform vec4 flash_color : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform vec4 tint_color : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform float tint_strength : hint_range(0.0, 1.0) = 0.0;

void fragment() {
	vec4 tex = texture(TEXTURE, UV) * COLOR;
	vec3 tinted = mix(tex.rgb, tex.rgb * tint_color.rgb + tint_color.rgb * 0.25, tint_strength);
	vec3 final_rgb = mix(tinted, flash_color.rgb, flash_amount);
	COLOR = vec4(final_rgb, tex.a);
}
