class_name HazardPool
extends Area2D

var rx: float = 96.0
var ry: float = 76.0
var pool_kind: String = "lava" # "lava" or "venom"
var biome_id: String = "fungal"

var outer_rim_poly: PackedVector2Array = PackedVector2Array()
var inner_pool_poly: PackedVector2Array = PackedVector2Array()
var rim_cracks: Array[PackedVector2Array] = []
var rim_pebbles: Array[PackedVector2Array] = []

var _collision_poly: CollisionPolygon2D
var _liquid_poly: Polygon2D
var _particles: GPUParticles2D
var _light: PointLight2D

static var _lava_shader: Shader = null
static var _bubble_tex: Texture2D = null
static var _light_tex: Texture2D = null


func configure(pos: Vector2, p_rx: float, p_ry: float, p_kind: String, p_biome: String, p_seed: int) -> void:
	position = pos
	rx = p_rx
	ry = p_ry
	pool_kind = p_kind
	biome_id = p_biome
	collision_layer = GameConfig.LAYER_HAZARDS
	collision_mask = 0
	monitoring = false
	monitorable = true

	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = p_seed
	var wave_seed: float = float(p_seed % 997) * 0.17

	outer_rim_poly = _build_organic_contour(rx + 9.0, ry + 8.0, wave_seed)
	inner_pool_poly = _build_organic_contour(rx - 4.0, ry - 4.0, wave_seed + 0.45)

	# Radial cracks etched into the rocky crater lip
	rim_cracks.clear()
	for i in range(8):
		var ca: float = (float(i) / 8.0) * TAU + rng.randf_range(-0.22, 0.22)
		var p1: Vector2 = Vector2(cos(ca) * rx * 0.88, sin(ca) * ry * 0.88)
		var pm: Vector2 = Vector2(cos(ca + 0.08) * rx * 0.99, sin(ca + 0.08) * ry * 0.99)
		var p2: Vector2 = Vector2(cos(ca - 0.05) * rx * 1.11, sin(ca - 0.05) * ry * 1.11)
		rim_cracks.append(PackedVector2Array([p1, pm, p2]))

	# Small angular basalt rim stones around the pool lip
	rim_pebbles.clear()
	for k in range(5):
		var pa: float = wave_seed * 0.7 + float(k) * 1.28 + rng.randf_range(-0.25, 0.25)
		var center: Vector2 = Vector2(cos(pa) * (rx + 9.0), sin(pa) * (ry + 8.0))
		var pr: float = rng.randf_range(7.0, 12.0)
		rim_pebbles.append(PackedVector2Array([
			center + Vector2(-pr, pr * 0.2),
			center + Vector2(-pr * 0.35, -pr * 0.78),
			center + Vector2(pr * 0.68, -pr * 0.55),
			center + Vector2(pr * 0.92, pr * 0.35),
			center + Vector2(pr * 0.1, pr * 0.8),
		]))

	if _collision_poly == null:
		_collision_poly = CollisionPolygon2D.new()
		add_child(_collision_poly)
	_collision_poly.polygon = inner_pool_poly

	_setup_liquid_polygon()
	_setup_particles()
	_setup_light()
	queue_redraw()


func _build_organic_contour(rad_x: float, rad_y: float, seed_val: float) -> PackedVector2Array:
	var segs: int = 24
	var pts: PackedVector2Array = PackedVector2Array()
	for s in range(segs):
		var a: float = (float(s) / float(segs)) * TAU
		var wobble: float = (
			1.0
			+ sin(a * 3.0 + seed_val * 1.7) * 0.085
			+ cos(a * 5.0 - seed_val * 2.3) * 0.055
			+ sin(a * 2.0 + seed_val * 0.9) * 0.04
		)
		pts.append(Vector2(cos(a) * rad_x * wobble, sin(a) * rad_y * wobble))
	return pts


func _setup_liquid_polygon() -> void:
	if _lava_shader == null:
		_lava_shader = load("res://shaders/lava_shimmer.gdshader") as Shader

	if _liquid_poly == null:
		_liquid_poly = Polygon2D.new()
		_liquid_poly.z_index = 0
		add_child(_liquid_poly)

	_liquid_poly.polygon = inner_pool_poly
	var uvs: PackedVector2Array = PackedVector2Array()
	for pt in inner_pool_poly:
		var u: float = clampf((pt.x / maxf(1.0, rx * 2.0)) + 0.5, 0.0, 1.0)
		var v: float = clampf((pt.y / maxf(1.0, ry * 2.0)) + 0.5, 0.0, 1.0)
		uvs.append(Vector2(u, v))
	_liquid_poly.uv = uvs

	var mat: ShaderMaterial = ShaderMaterial.new()
	mat.shader = _lava_shader
	mat.set_shader_parameter("is_venom", 1.0 if pool_kind == "venom" else 0.0)
	mat.set_shader_parameter("speed", 1.45 if pool_kind == "lava" else 1.15)
	mat.set_shader_parameter("wave_strength", 0.026)
	_liquid_poly.material = mat


func _setup_particles() -> void:
	if _bubble_tex == null:
		var img: Image = Image.create(16, 16, false, Image.FORMAT_RGBA8)
		img.fill(Color(0, 0, 0, 0))
		for y in range(16):
			for x in range(16):
				var d: float = Vector2(float(x) - 7.5, float(y) - 7.5).length()
				if d <= 5.0:
					img.set_pixel(x, y, Color.WHITE)
				elif d <= 7.2:
					img.set_pixel(x, y, GameConfig.COL_OUTLINE)
		_bubble_tex = ImageTexture.create_from_image(img)

	if _particles == null:
		_particles = GPUParticles2D.new()
		_particles.z_index = 1
		add_child(_particles)

	var pmat: ParticleProcessMaterial = ParticleProcessMaterial.new()
	pmat.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pmat.emission_box_extents = Vector3(rx * 0.65, ry * 0.55, 0.0)
	pmat.direction = Vector3(0.0, -1.0, 0.0)
	pmat.spread = 28.0
	pmat.initial_velocity_min = 14.0
	pmat.initial_velocity_max = 36.0
	pmat.gravity = Vector3(0.0, -18.0, 0.0)
	pmat.scale_min = 0.55
	pmat.scale_max = 1.25
	pmat.color = Color("#ffbd45") if pool_kind == "lava" else Color("#a5e862")

	_particles.texture = _bubble_tex
	_particles.process_material = pmat
	_particles.amount = 14
	_particles.lifetime = 1.25
	_particles.preprocess = 0.6
	_particles.emitting = true


func _setup_light() -> void:
	if _light_tex == null:
		var gtex: GradientTexture2D = GradientTexture2D.new()
		gtex.width = 128
		gtex.height = 128
		gtex.fill = GradientTexture2D.FILL_RADIAL
		gtex.fill_from = Vector2(0.5, 0.5)
		gtex.fill_to = Vector2(0.5, 0.0)
		var grad: Gradient = Gradient.new()
		grad.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0)])
		gtex.gradient = grad
		_light_tex = gtex

	if _light == null:
		_light = PointLight2D.new()
		_light.texture = _light_tex
		_light.texture_scale = 2.6
		add_child(_light)
	_light.color = Color("#ff8838") if pool_kind == "lava" else Color("#7ce650")
	_light.energy = 0.0 # Activated softly during Darkness Waves!


func set_darkness_light(enabled: bool) -> void:
	if _light != null:
		_light.energy = 1.15 if enabled else 0.0


func contains_point(world_pos: Vector2, pad: float = 0.0) -> bool:
	var rel: Vector2 = world_pos - global_position
	var nx: float = rel.x / maxf(1.0, rx + pad)
	var ny: float = rel.y / maxf(1.0, ry + pad)
	return (nx * nx + ny * ny) <= 1.0


func _draw() -> void:
	if outer_rim_poly.size() < 3:
		return
	var pal: Dictionary = GameConfig.get_biome_palette(biome_id)
	var rock_shadow: Color = pal["rock_shadow"]
	var rock_fill: Color = pal["rock_fill"]

	# 1. Soft scorched crater apron
	var apron: PackedVector2Array = PackedVector2Array()
	for pt in outer_rim_poly:
		apron.append(pt * 1.07)
	draw_colored_polygon(apron, Color(0.043, 0.039, 0.047, 0.30))

	# 2. Dark cracked rocky rim
	draw_colored_polygon(outer_rim_poly, rock_shadow)
	var rim_hi: PackedVector2Array = PackedVector2Array()
	for pt in outer_rim_poly:
		rim_hi.append(pt * 0.94 + Vector2(-3.0, -3.0))
	draw_colored_polygon(rim_hi, rock_fill)

	var closed_outer: PackedVector2Array = outer_rim_poly.duplicate()
	closed_outer.append(outer_rim_poly[0])
	draw_polyline(closed_outer, GameConfig.COL_OUTLINE, 4.0, true)

	# 3. Radial cracks etched into crater rim
	for cr in rim_cracks:
		draw_polyline(cr, GameConfig.COL_OUTLINE, 2.4, true)

	# 4. Inner black ledge rim around liquid pool
	var closed_inner: PackedVector2Array = inner_pool_poly.duplicate()
	closed_inner.append(inner_pool_poly[0])
	draw_polyline(closed_inner, GameConfig.COL_OUTLINE, 3.6, true)

	# 5. Angular stones hugging the rocky lip
	for idx in range(rim_pebbles.size()):
		var peb: PackedVector2Array = rim_pebbles[idx]
		draw_colored_polygon(peb, rock_fill if (idx % 2 == 0) else rock_shadow)
		var c_peb: PackedVector2Array = peb.duplicate()
		c_peb.append(peb[0])
		draw_polyline(c_peb, GameConfig.COL_OUTLINE, 2.8, true)
