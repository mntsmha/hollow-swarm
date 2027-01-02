class_name VfxManager
extends Node2D

var _shockwave_layer: CanvasLayer
var _shockwave_rect: ColorRect
var _shockwave_mat: ShaderMaterial
var _shockwave_tween: Tween = null

var _dissolve_shader: Shader
var _circle_tex: Texture2D
var _square_tex: Texture2D
var _cloud_tex: Texture2D
var _font: Font

# Lightweight drawn transient effects (ground shockwaves, lightning arcs, floating damage numbers, organic spore clouds)
var _rings: Array[Dictionary] = []
var _bolts: Array[Dictionary] = []
var _texts: Array[Dictionary] = []
var _decals: Array[Dictionary] = []

var _hitstop_active: bool = false
var _slowmo_active: bool = false


func _ready() -> void:
	z_index = 20
	_dissolve_shader = load("res://shaders/dissolve.gdshader") as Shader
	_font = load("res://assets/fonts/Tajawal-ExtraBold.ttf") as Font
	_build_particle_textures()
	_setup_screen_shockwave()


func _build_particle_textures() -> void:
	# 1. Cartoon outlined circle particle texture
	var c_img: Image = Image.create(16, 16, false, Image.FORMAT_RGBA8)
	c_img.fill(Color(0, 0, 0, 0))
	for y in range(16):
		for x in range(16):
			var d: float = Vector2(float(x) - 7.5, float(y) - 7.5).length()
			if d <= 5.0:
				c_img.set_pixel(x, y, Color.WHITE)
			elif d <= 7.2:
				c_img.set_pixel(x, y, GameConfig.COL_OUTLINE)
	_circle_tex = ImageTexture.create_from_image(c_img)

	# 2. Angular cartoon rock/shard fragment texture
	var s_img: Image = Image.create(16, 16, false, Image.FORMAT_RGBA8)
	s_img.fill(Color(0, 0, 0, 0))
	for y in range(2, 14):
		for x in range(2, 14):
			var border: bool = x <= 3 or x >= 12 or y <= 3 or y >= 12
			s_img.set_pixel(x, y, GameConfig.COL_OUTLINE if border else Color.WHITE)
	_square_tex = ImageTexture.create_from_image(s_img)

	# 3. Soft multi-lobe organic spore puff texture (NOT repetitive flat circles!)
	var p_img: Image = Image.create(48, 48, false, Image.FORMAT_RGBA8)
	p_img.fill(Color(0, 0, 0, 0))
	var lobes: Array[Vector3] = [
		Vector3(24.0, 24.0, 14.0),
		Vector3(16.0, 22.0, 11.0),
		Vector3(31.0, 21.0, 10.5),
		Vector3(22.0, 15.0, 10.0),
		Vector3(26.0, 31.0, 10.0),
	]
	for y in range(48):
		for x in range(48):
			var best: float = 0.0
			for lobe in lobes:
				var d: float = Vector2(float(x) - lobe.x, float(y) - lobe.y).length()
				var val: float = clampf(1.0 - (d / lobe.z), 0.0, 1.0)
				best = maxf(best, val)
			if best > 0.05:
				var a: float = smoothstep(0.05, 0.58, best) * 0.85
				p_img.set_pixel(x, y, Color(1.0, 1.0, 1.0, a))
	_cloud_tex = ImageTexture.create_from_image(p_img)


func _setup_screen_shockwave() -> void:
	_shockwave_layer = CanvasLayer.new()
	_shockwave_layer.layer = 5
	add_child(_shockwave_layer)

	_shockwave_rect = ColorRect.new()
	_shockwave_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_shockwave_rect.visible = false
	_shockwave_layer.add_child(_shockwave_rect)
	_shockwave_rect.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	_shockwave_mat = ShaderMaterial.new()
	_shockwave_mat.shader = load("res://shaders/shockwave.gdshader") as Shader
	_shockwave_mat.set_shader_parameter("force", 0.0)
	_shockwave_rect.material = _shockwave_mat


var _shockwave_active: bool = false
var _shockwave_t: float = 0.0
var _shockwave_dur: float = 0.30
var _shockwave_max_r: float = 0.55
var _shockwave_force: float = 0.024


func trigger_screen_shockwave(world_pos: Vector2, camera: Camera2D, tint: Color = Color(0.95, 0.92, 0.85, 0.16), max_radius: float = 0.55, duration: float = 0.30, peak_force: float = 0.026) -> void:
	if _shockwave_rect == null or _shockwave_mat == null:
		return
	var vp: Vector2 = get_viewport_rect().size
	if vp.x <= 1.0 or vp.y <= 1.0:
		return
	var screen_pos: Vector2 = vp * 0.5
	if camera != null:
		var canvas_xform: Transform2D = get_viewport().get_canvas_transform()
		screen_pos = canvas_xform * world_pos
	var center_uv: Vector2 = Vector2(clampf(screen_pos.x / vp.x, 0.05, 0.95), clampf(screen_pos.y / vp.y, 0.05, 0.95))

	_shockwave_rect.visible = true
	_shockwave_mat.set_shader_parameter("center", center_uv)
	_shockwave_mat.set_shader_parameter("aspect_ratio", vp.x / maxf(1.0, vp.y))
	_shockwave_mat.set_shader_parameter("ring_tint", tint)
	_shockwave_mat.set_shader_parameter("radius", 0.02)
	_shockwave_mat.set_shader_parameter("force", peak_force)

	_shockwave_active = true
	_shockwave_t = 0.0
	_shockwave_dur = maxf(0.1, duration)
	_shockwave_max_r = max_radius
	_shockwave_force = peak_force


func trigger_micro_hitstop(duration_sec: float = GameConfig.HITSTOP_MICRO_SEC) -> void:
	if _hitstop_active or _slowmo_active:
		return
	_hitstop_active = true
	Engine.time_scale = 0.06
	get_tree().create_timer(duration_sec, true, false, true).timeout.connect(func() -> void:
		_hitstop_active = false
		if not _slowmo_active:
			Engine.time_scale = 1.0
	)


func trigger_perfect_dodge_slowmo(world_pos: Vector2, camera: Camera2D) -> void:
	_slowmo_active = true
	Engine.time_scale = GameConfig.PERFECT_DODGE_SLOWMO_SCALE
	# Crisp fast shockwave ring + very gentle screen ripple + brief 0.15s slow-mo (NO huge blurry cyan circle!)
	trigger_screen_shockwave(world_pos, camera, Color(0.92, 0.96, 1.0, 0.14), 0.42, 0.24, 0.018)
	spawn_ring(world_pos, 76.0, Color("#e8f4ff"), 3.2, 0.21)
	get_tree().create_timer(GameConfig.PERFECT_DODGE_SLOWMO_REAL_SEC, true, false, true).timeout.connect(func() -> void:
		_slowmo_active = false
		Engine.time_scale = 1.0
	)


func spawn_dissolve_corpse(world_pos: Vector2, tex: Texture2D, draw_size: float, facing_sign: float, edge_col: Color) -> void:
	if tex == null or _dissolve_shader == null:
		return
	var spr: Sprite2D = Sprite2D.new()
	spr.texture = tex
	spr.position = world_pos
	var tex_sz: Vector2 = tex.get_size()
	var sc: float = draw_size / maxf(1.0, maxf(tex_sz.x, tex_sz.y))
	spr.scale = Vector2(sc * facing_sign, sc)
	spr.z_index = 2

	var mat: ShaderMaterial = ShaderMaterial.new()
	mat.shader = _dissolve_shader
	mat.set_shader_parameter("dissolve_amount", 0.0)
	mat.set_shader_parameter("edge_color", edge_col)
	spr.material = mat
	add_child(spr)

	var tw: Tween = create_tween()
	tw.tween_method(func(v: float) -> void:
		if is_instance_valid(spr):
			mat.set_shader_parameter("dissolve_amount", v)
	, 0.0, 1.0, 0.28).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.tween_callback(spr.queue_free)


func spawn_gpu_burst(world_pos: Vector2, color: Color, amount: int = 12, speed_min: float = 65.0, speed_max: float = 185.0, lifetime: float = 0.42, use_square: bool = false, dir: Vector2 = Vector2.ZERO, spread_deg: float = 180.0, scale_mult: float = 1.0) -> void:
	var p: GPUParticles2D = GPUParticles2D.new()
	p.position = world_pos
	p.one_shot = true
	p.explosiveness = 0.92
	p.amount = maxi(3, amount)
	p.lifetime = lifetime
	p.texture = _square_tex if use_square else _circle_tex

	var mat: ParticleProcessMaterial = ParticleProcessMaterial.new()
	if dir.length_squared() > 0.01:
		var dn: Vector2 = dir.normalized()
		mat.direction = Vector3(dn.x, dn.y, 0.0)
		mat.spread = spread_deg
	else:
		mat.direction = Vector3(0.0, -1.0, 0.0)
		mat.spread = 180.0
	mat.initial_velocity_min = speed_min
	mat.initial_velocity_max = speed_max
	mat.damping_min = 120.0
	mat.damping_max = 220.0
	mat.gravity = Vector3(0.0, 90.0, 0.0)
	mat.scale_min = 0.55 * scale_mult
	mat.scale_max = 1.15 * scale_mult
	mat.color = color

	var scale_curve: Curve = Curve.new()
	scale_curve.add_point(Vector2(0.0, 1.0))
	scale_curve.add_point(Vector2(0.75, 0.8))
	scale_curve.add_point(Vector2(1.0, 0.0))
	var ct: CurveTexture = CurveTexture.new()
	ct.curve = scale_curve
	mat.scale_curve = ct

	p.process_material = mat
	p.emitting = true
	add_child(p)
	get_tree().create_timer(lifetime + 0.15).timeout.connect(func() -> void:
		if is_instance_valid(p):
			p.queue_free()
	)


func spawn_step_dust(world_pos: Vector2, move_dir: Vector2 = Vector2.ZERO) -> void:
	spawn_gpu_burst(world_pos, Color("#9c908c", 0.78), 4, 24.0, 62.0, 0.30, false, -move_dir, 55.0, 0.65)


func spawn_burrow_dust(world_pos: Vector2) -> void:
	spawn_gpu_burst(world_pos, Color("#6b4c34", 0.90), 6, 32.0, 95.0, 0.36, true, Vector2(0.0, -1.0), 120.0, 0.82)
	spawn_gpu_burst(world_pos, Color("#8f7258", 0.72), 4, 18.0, 56.0, 0.34, false, Vector2(0.0, -1.0), 140.0, 0.75)


func spawn_hit_sparks(world_pos: Vector2, dir: Vector2, body_color: Color) -> void:
	spawn_gpu_burst(world_pos, body_color, 7, 90.0, 210.0, 0.28, true, dir, 52.0, 0.8)


func spawn_death_burst(world_pos: Vector2, body_color: Color, radius: float, hit_dir: Vector2) -> void:
	spawn_gpu_burst(world_pos, body_color, 14, 80.0, 230.0, 0.44, true, hit_dir, 140.0, clampf(radius / 18.0, 0.85, 1.5))
	spawn_ring(world_pos, radius * 2.2, body_color, 3.5, 0.24)
	_decals.append({"pos": world_pos, "radius": radius * 0.75, "color": Color(body_color.r * 0.4, body_color.g * 0.4, body_color.b * 0.4, 0.26), "life": 4.0, "max_life": 4.0})
	if _decals.size() > 16:
		_decals.pop_front()


func spawn_explosion(world_pos: Vector2, radius: float, outer_col: Color, core_col: Color) -> void:
	spawn_gpu_burst(world_pos, outer_col, 22, radius * 1.1, radius * 2.5, 0.48, false, Vector2.ZERO, 180.0, 1.35)
	spawn_gpu_burst(world_pos, core_col, 12, radius * 0.5, radius * 1.4, 0.36, true, Vector2.ZERO, 180.0, 1.0)
	spawn_ring(world_pos, radius, outer_col, 6.0, 0.30)
	spawn_ring(world_pos, radius * 0.72, core_col, 3.5, 0.22)


func spawn_rock_shatter(world_pos: Vector2, radius: float) -> void:
	spawn_gpu_burst(world_pos, Color("#6b5f5c"), 16, 85.0, 240.0, 0.46, true, Vector2.ZERO, 180.0, 1.25)
	spawn_ring(world_pos, radius * 1.1, GameConfig.COL_WARM_BONE, 4.0, 0.26)


func spawn_toxic_cloud_emitter(world_pos: Vector2, radius: float, duration: float, tint: Color = Color("#7e5ce6")) -> void:
	# Organic billowing fading spore clouds using soft multi-lobe GPUParticles2D (NOT flat repeated circles!)
	var p: GPUParticles2D = GPUParticles2D.new()
	p.position = world_pos
	p.z_index = -1
	p.amount = 14
	p.lifetime = minf(duration, 1.35)
	p.one_shot = true
	p.explosiveness = 0.55
	p.texture = _cloud_tex

	var mat: ParticleProcessMaterial = ParticleProcessMaterial.new()
	mat.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE
	mat.emission_sphere_radius = radius * 0.62
	mat.direction = Vector3(0.0, -1.0, 0.0)
	mat.spread = 180.0
	mat.initial_velocity_min = 8.0
	mat.initial_velocity_max = 26.0
	mat.gravity = Vector3(0.0, -10.0, 0.0)
	mat.angular_velocity_min = -45.0
	mat.angular_velocity_max = 45.0
	mat.scale_min = 0.75
	mat.scale_max = 1.45

	var grad: Gradient = Gradient.new()
	grad.offsets = PackedFloat32Array([0.0, 0.25, 0.75, 1.0])
	grad.colors = PackedColorArray([
		Color(tint.r, tint.g, tint.b, 0.0),
		Color(tint.r, tint.g, tint.b, 0.72),
		Color(tint.r * 0.85, tint.g * 1.05, tint.b * 0.9, 0.48),
		Color(tint.r, tint.g, tint.b, 0.0),
	])
	var gt: GradientTexture1D = GradientTexture1D.new()
	gt.gradient = grad
	mat.color_ramp = gt

	p.process_material = mat
	p.emitting = true
	add_child(p)
	get_tree().create_timer(duration + 0.4).timeout.connect(func() -> void:
		if is_instance_valid(p):
			p.queue_free()
	)


func spawn_ring(world_pos: Vector2, max_radius: float, color: Color, width: float = 4.0, duration: float = 0.28) -> void:
	_rings.append({
		"pos": world_pos,
		"max_r": max_radius,
		"color": color,
		"width": width,
		"t": 0.0,
		"dur": duration,
	})


func spawn_lightning_bolt(from_pos: Vector2, to_pos: Vector2, color: Color = Color("#6be0ff")) -> void:
	var pts: PackedVector2Array = PackedVector2Array([from_pos])
	var segs: int = 5
	var perp: Vector2 = (to_pos - from_pos).normalized().orthogonal()
	for i in range(1, segs):
		var frac: float = float(i) / float(segs)
		var base: Vector2 = from_pos.lerp(to_pos, frac)
		pts.append(base + perp * randf_range(-16.0, 16.0))
	pts.append(to_pos)
	_bolts.append({"pts": pts, "color": color, "t": 0.0, "dur": 0.18})


func spawn_floating_text(world_pos: Vector2, text: String, color: Color = Color.WHITE, scale_mult: float = 1.0, force_show: bool = false) -> void:
	if not force_show and not bool(SaveManager.settings.get("damage_numbers", true)):
		return
	if _texts.size() >= 38:
		_texts.pop_front()
	_texts.append({
		"pos": world_pos + Vector2(randf_range(-10.0, 10.0), -8.0),
		"vel": Vector2(randf_range(-24.0, 24.0), -64.0),
		"text": text,
		"color": color,
		"scale": scale_mult,
		"t": 0.0,
		"dur": 0.68,
	})


func clear_all() -> void:
	_rings.clear()
	_bolts.clear()
	_texts.clear()
	_decals.clear()
	_shockwave_active = false
	if _shockwave_rect != null:
		_shockwave_rect.visible = false
	Engine.time_scale = 1.0
	_hitstop_active = false
	_slowmo_active = false
	queue_redraw()


func _process(delta: float) -> void:
	var dirty: bool = false

	if _shockwave_active and _shockwave_mat != null:
		var real_dt: float = delta / maxf(0.04, Engine.time_scale)
		_shockwave_t += real_dt
		var p: float = clampf(_shockwave_t / _shockwave_dur, 0.0, 1.0)
		var ease_r: float = 1.0 - pow(1.0 - p, 3.0)
		var ease_f: float = (1.0 - p) * (1.0 - p)
		_shockwave_mat.set_shader_parameter("radius", lerpf(0.02, _shockwave_max_r, ease_r))
		_shockwave_mat.set_shader_parameter("force", _shockwave_force * ease_f)
		if p >= 1.0:
			_shockwave_active = false
			if _shockwave_rect != null:
				_shockwave_rect.visible = false

	for i in range(_decals.size() - 1, -1, -1):
		_decals[i]["life"] = float(_decals[i]["life"]) - delta
		dirty = true
		if float(_decals[i]["life"]) <= 0.0:
			_decals.remove_at(i)

	for i in range(_rings.size() - 1, -1, -1):
		_rings[i]["t"] = float(_rings[i]["t"]) + delta
		dirty = true
		if float(_rings[i]["t"]) >= float(_rings[i]["dur"]):
			_rings.remove_at(i)

	for i in range(_bolts.size() - 1, -1, -1):
		_bolts[i]["t"] = float(_bolts[i]["t"]) + delta
		dirty = true
		if float(_bolts[i]["t"]) >= float(_bolts[i]["dur"]):
			_bolts.remove_at(i)

	for i in range(_texts.size() - 1, -1, -1):
		var item: Dictionary = _texts[i]
		item["t"] = float(item["t"]) + delta
		var vel: Vector2 = item["vel"]
		item["pos"] = (item["pos"] as Vector2) + vel * delta
		item["vel"] = vel * exp(-4.5 * delta)
		dirty = true
		if float(item["t"]) >= float(item["dur"]):
			_texts.remove_at(i)

	if dirty:
		queue_redraw()


func _draw() -> void:
	# 1. Fast-fading floor stains
	for d in _decals:
		var ratio: float = clampf(float(d["life"]) / float(d["max_life"]), 0.0, 1.0)
		var col: Color = d["color"]
		draw_circle(d["pos"], float(d["radius"]), Color(col.r, col.g, col.b, col.a * ratio))

	# 2. Expanding cartoon shockwave rings
	for r in _rings:
		var p: float = clampf(float(r["t"]) / maxf(0.01, float(r["dur"])), 0.0, 1.0)
		var ease_p: float = 1.0 - pow(1.0 - p, 3.0)
		var rad: float = lerpf(8.0, float(r["max_r"]), ease_p)
		var alpha: float = 1.0 - p
		var col: Color = r["color"]
		var w: float = maxf(1.5, float(r["width"]) * (1.0 - p * 0.6))
		draw_arc(r["pos"], rad, 0.0, TAU, 36, Color(GameConfig.COL_OUTLINE.r, GameConfig.COL_OUTLINE.g, GameConfig.COL_OUTLINE.b, alpha * 0.85), w + 3.0, true)
		draw_arc(r["pos"], rad, 0.0, TAU, 36, Color(col.r, col.g, col.b, alpha), w, true)

	# 3. Chain lightning bolts (Thunder Spear & Lightning Magnet!)
	for b in _bolts:
		var p: float = clampf(float(b["t"]) / maxf(0.01, float(b["dur"])), 0.0, 1.0)
		var alpha: float = 1.0 - p
		var col: Color = b["color"]
		var pts: PackedVector2Array = b["pts"]
		draw_polyline(pts, Color(GameConfig.COL_OUTLINE.r, GameConfig.COL_OUTLINE.g, GameConfig.COL_OUTLINE.b, alpha), 7.5, true)
		draw_polyline(pts, Color(col.r, col.g, col.b, alpha), 4.2, true)
		draw_polyline(pts, Color(1.0, 1.0, 1.0, alpha), 1.8, true)

	# 4. Crisp outlined floating damage / combo numbers
	if _font != null:
		for item in _texts:
			var p: float = clampf(float(item["t"]) / maxf(0.01, float(item["dur"])), 0.0, 1.0)
			var alpha: float = 1.0 if p < 0.65 else clampf(1.0 - (p - 0.65) / 0.35, 0.0, 1.0)
			var fsize: int = roundi(20.0 * float(item["scale"]))
			var txt: String = str(item["text"])
			var pos: Vector2 = item["pos"]
			var col: Color = item["color"]
			draw_string_outline(_font, pos, txt, HORIZONTAL_ALIGNMENT_CENTER, -1, fsize, 5, Color(GameConfig.COL_OUTLINE.r, GameConfig.COL_OUTLINE.g, GameConfig.COL_OUTLINE.b, alpha))
			draw_string(_font, pos, txt, HORIZONTAL_ALIGNMENT_CENTER, -1, fsize, Color(col.r, col.g, col.b, alpha))
