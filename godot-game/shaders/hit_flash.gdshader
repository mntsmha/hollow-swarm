shader_type canvas_item;

uniform float flash_amount : hint_range(0.0, 1.0) = 0.0;
uniform float mix_amount : hint_range(0.0, 1.0) = 0.48;
uniform vec4 flash_color : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform vec4 tint_color : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform float tint_strength : hint_range(0.0, 1.0) = 0.0;

void fragment() {
	vec4 tex = texture(TEXTURE, UV) * COLOR;
	// Protect thick black cartoon outlines and dark eyes from washing out on hit flash
	float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
	float ink_preserve = smoothstep(0.07, 0.24, lum);
	vec3 tinted = mix(tex.rgb, tex.rgb * tint_color.rgb + tint_color.rgb * 0.22, tint_strength * ink_preserve);
	float effective_flash = clamp(flash_amount, 0.0, 1.0) * mix_amount * ink_preserve;
	vec3 final_rgb = mix(tinted, flash_color.rgb, effective_flash);
	COLOR = vec4(final_rgb, tex.a);
}
