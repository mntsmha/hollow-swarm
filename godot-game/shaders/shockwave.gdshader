shader_type canvas_item;

uniform sampler2D screen_texture : hint_screen_texture, filter_linear_mipmap;
uniform vec2 center = vec2(0.5, 0.5);
uniform float radius : hint_range(0.0, 1.6) = 0.0;
uniform float thickness : hint_range(0.01, 0.25) = 0.042;
uniform float force : hint_range(0.0, 0.12) = 0.0;
uniform float aspect_ratio = 1.7777;
uniform vec4 ring_tint : source_color = vec4(0.95, 0.92, 0.86, 0.14);

void fragment() {
	if (force <= 0.0004) {
		COLOR = vec4(0.0);
	} else {
		vec2 uv = SCREEN_UV;
		vec2 scaled_uv = (uv - center) * vec2(aspect_ratio, 1.0);
		float dist = length(scaled_uv);

		// Clean crisp thin ripple wave without giant blurry opaque circles
		float ring = (1.0 - smoothstep(radius - thickness, radius, dist)) *
			smoothstep(radius - thickness * 1.9, radius - thickness * 0.45, dist);

		vec2 dir = normalize(scaled_uv + vec2(0.0001));
		vec2 disp = dir * ring * force / vec2(aspect_ratio, 1.0);
		vec4 screen_col = texture(screen_texture, clamp(uv - disp, vec2(0.001), vec2(0.999)));

		vec3 final_col = mix(screen_col.rgb, ring_tint.rgb, ring * ring_tint.a);
		COLOR = vec4(final_col, smoothstep(0.01, 0.18, ring));
	}
}
