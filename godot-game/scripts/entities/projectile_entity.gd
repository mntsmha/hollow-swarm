class_name ProjectileEntity
extends Node2D

var is_player: bool = true
var owner_player_id: int = 1
var style: String = "spine" # spine, ember, venom, ricochet_bolt, magma_shell, plague_orb, enemy_acid, enemy_ember, enemy_pebble, enemy_sniper
var velocity: Vector2 = Vector2.ZERO
var radius: float = 7.0
var damage: int = 12
var knockback: float = 160.0
var lifetime: float = 0.65
var pierce_left: int = 0
var bounces_left: int = 0
var splash_radius: float = 0.0
var leaves_fire_pool: bool = false
var is_crit: bool = false
var alive: bool = true
var hit_ids: Dictionary = {}

var _age: float = 0.0
var _tail: Line2D
var _tail_pts: Array[Vector2] = []


func configure(params: Dictionary) -> void:
	is_player = bool(params.get("is_player", true))
	owner_player_id = int(params.get("owner_player_id", 1))
	style = str(params.get("style", "spine"))
	global_position = params.get("pos", Vector2.ZERO)
	velocity = params.get("vel", Vector2.RIGHT * 500.0)
	radius = float(params.get("radius", 7.0))
	damage = int(params.get("damage", 12))
	knockback = float(params.get("knockback", 160.0))
	lifetime = float(params.get("lifetime", 0.65))
	pierce_left = int(params.get("pierce", 0))
	bounces_left = int(params.get("bounces", 0))
	splash_radius = float(params.get("splash_radius", 0.0))
	leaves_fire_pool = bool(params.get("leaves_fire_pool", false))
	is_crit = bool(params.get("is_crit", false))
	rotation = velocity.angle()
	z_index = 12
	_age = 0.0

	if _tail == null:
		_tail = Line2D.new()
		_tail.top_level = true
		_tail.z_index = 11
		_tail.antialiased = true
		_tail.joint_mode = Line2D.LINE_JOINT_ROUND
		_tail.end_cap_mode = Line2D.LINE_CAP_ROUND
		var c: Curve = Curve.new()
		c.add_point(Vector2(0.0, 0.0))
		c.add_point(Vector2(1.0, 1.0))
		_tail.width_curve = c
		add_child(_tail)

	# Delicate wind streak behind arrows / subtle glow wake behind fire & venom orbs
	var is_arrow: bool = (style == "spine" or style == "ricochet_bolt" or style == "enemy_sniper")
	_tail.width = 3.2 if is_arrow else maxf(4.5, radius * 0.85)
	var col: Color = _get_core_color()
	var tail_alpha: float = 0.34 if is_arrow else 0.48
	var g: Gradient = Gradient.new()
	g.colors = PackedColorArray([Color(col.r, col.g, col.b, 0.0), Color(col.r, col.g, col.b, tail_alpha)])
	_tail.gradient = g
	_tail_pts = [global_position]
	queue_redraw()


func step_physics(dt: float, world_2d: World2D) -> Dictionary:
	if not alive:
		return {"hit_wall": false, "bounced": false, "pos": global_position}

	_age += dt
	lifetime -= dt
	if lifetime <= 0.0:
		alive = false
		return {"hit_wall": false, "bounced": false, "pos": global_position}

	var prev_pos: Vector2 = global_position
	var next_pos: Vector2 = prev_pos + velocity * dt

	# Real Godot 2D Physics Raycast against StaticBody2D walls & polygonal rocks!
	var space: PhysicsDirectSpaceState2D = world_2d.direct_space_state
	var query: PhysicsRayQueryParameters2D = PhysicsRayQueryParameters2D.create(prev_pos, next_pos, GameConfig.LAYER_WALLS)
	var hit: Dictionary = space.intersect_ray(query)

	if not hit.is_empty():
		var hit_pos: Vector2 = hit["position"]
		var hit_norm: Vector2 = hit["normal"]
		if bounces_left > 0:
			bounces_left -= 1
			velocity = velocity.bounce(hit_norm)
			global_position = hit_pos + hit_norm * (radius + 2.0)
			rotation = velocity.angle()
			lifetime = maxf(lifetime, 0.35)
			hit_ids.clear()
			_push_tail()
			queue_redraw()
			return {"hit_wall": true, "bounced": true, "pos": hit_pos, "normal": hit_norm}
		else:
			global_position = hit_pos
			alive = false
			return {"hit_wall": true, "bounced": false, "pos": hit_pos, "normal": hit_norm}

	global_position = next_pos
	_push_tail()
	if style == "ember" or style == "magma_shell" or style == "enemy_ember" or style == "enemy_pebble":
		queue_redraw()
	return {"hit_wall": false, "bounced": false, "pos": global_position}


func _push_tail() -> void:
	_tail_pts.append(global_position)
	var max_n: int = 4 if (style == "spine" or style == "ricochet_bolt") else 5
	while _tail_pts.size() > max_n:
		_tail_pts.pop_front()
	if _tail != null:
		_tail.points = PackedVector2Array(_tail_pts)


func _get_core_color() -> Color:
	match style:
		"ember", "magma_shell", "enemy_ember":
			return GameConfig.COL_EMBER_BRIGHT
		"venom", "plague_orb", "enemy_acid":
			return GameConfig.COL_VENOM_BRIGHT
		"ricochet_bolt":
			return Color("#62e8ff")
		"enemy_sniper":
			return Color("#ff5252")
		"enemy_pebble":
			return Color("#a67c52")
		_:
			return Color("#f5ebd6")


func _draw() -> void:
	if style == "spine" or style == "ricochet_bolt" or style == "enemy_sniper":
		_draw_cartoon_arrow()
	elif style == "ember" or style == "magma_shell" or style == "enemy_ember":
		_draw_cartoon_fireball()
	elif style == "venom" or style == "plague_orb" or style == "enemy_acid":
		_draw_cartoon_venom_orb()
	elif style == "enemy_pebble":
		_draw_cartoon_pebble()
	else:
		_draw_cartoon_arrow()


func _draw_cartoon_arrow() -> void:
	var is_rico: bool = (style == "ricochet_bolt")
	var is_sniper: bool = (style == "enemy_sniper")
	var sc: float = 1.25 if (is_rico or is_sniper) else 1.05

	var shaft_col: Color = Color("#3a6e82") if is_rico else (Color("#5e2228") if is_sniper else Color("#8a6544"))
	var tip_col: Color = Color("#7ceeff") if is_rico else (Color("#ff4752") if is_sniper else Color("#f4ead6"))
	var fletch_col: Color = Color("#d4f7ff") if is_rico else (Color("#ff9999") if is_sniper else Color("#c94356"))

	# 1. Tail feather fletching (dark outlined paired fins)
	var fin_top: PackedVector2Array = PackedVector2Array([
		Vector2(-13.5 * sc, -5.2 * sc),
		Vector2(-7.0 * sc, -1.6 * sc),
		Vector2(-10.0 * sc, -0.5 * sc),
		Vector2(-15.2 * sc, -3.2 * sc),
	])
	var fin_bot: PackedVector2Array = PackedVector2Array([
		Vector2(-13.5 * sc, 5.2 * sc),
		Vector2(-7.0 * sc, 1.6 * sc),
		Vector2(-10.0 * sc, 0.5 * sc),
		Vector2(-15.2 * sc, 3.2 * sc),
	])
	for fin in [fin_top, fin_bot]:
		draw_colored_polygon(fin, fletch_col)
		var cf: PackedVector2Array = fin.duplicate()
		cf.append(fin[0])
		draw_polyline(cf, GameConfig.COL_OUTLINE, 2.2, true)

	# 2. Wooden / bone arrow shaft with thick black outline
	draw_line(Vector2(-12.5 * sc, 0.0), Vector2(6.0 * sc, 0.0), GameConfig.COL_OUTLINE, 6.4 * sc, true)
	draw_line(Vector2(-12.0 * sc, 0.0), Vector2(5.5 * sc, 0.0), shaft_col, 2.8 * sc, true)

	# 3. Sharp barbed cartoon arrowhead with crisp black outline & bright specular bevel
	var head: PackedVector2Array = PackedVector2Array([
		Vector2(14.5 * sc, 0.0),
		Vector2(2.5 * sc, -5.8 * sc),
		Vector2(5.2 * sc, 0.0),
		Vector2(2.5 * sc, 5.8 * sc),
	])
	draw_colored_polygon(head, tip_col)
	var hi: PackedVector2Array = PackedVector2Array([
		Vector2(12.2 * sc, 0.0),
		Vector2(4.2 * sc, -3.6 * sc),
		Vector2(5.8 * sc, 0.0),
	])
	draw_colored_polygon(hi, Color.WHITE)
	var ch: PackedVector2Array = head.duplicate()
	ch.append(head[0])
	draw_polyline(ch, GameConfig.COL_OUTLINE, 2.8, true)


func _draw_cartoon_fireball() -> void:
	var is_enemy: bool = (style == "enemy_ember")
	var flicker: float = 1.0 + sin(_age * 36.0) * 0.14
	var r: float = radius
	var outer: Color = Color("#ff4b1f") if is_enemy else GameConfig.COL_EMBER
	var core: Color = Color("#ffe566") if is_enemy else GameConfig.COL_EMBER_BRIGHT

	var flame: PackedVector2Array = PackedVector2Array([
		Vector2(r * 1.25, 0.0),
		Vector2(r * 0.55, -r * 0.92),
		Vector2(-r * 0.45, -r * 0.85),
		Vector2(-r * 1.75 * flicker, -r * 0.42),
		Vector2(-r * 1.05, 0.0),
		Vector2(-r * 1.75 * flicker, r * 0.42),
		Vector2(-r * 0.45, r * 0.85),
		Vector2(r * 0.55, r * 0.92),
	])
	draw_colored_polygon(flame, outer)
	var cf: PackedVector2Array = flame.duplicate()
	cf.append(flame[0])
	draw_polyline(cf, GameConfig.COL_OUTLINE, 3.2, true)
	draw_circle(Vector2(r * 0.22, 0.0), r * 0.58, core)
	draw_circle(Vector2(r * 0.38, -r * 0.10), r * 0.26, Color.WHITE)


func _draw_cartoon_venom_orb() -> void:
	var is_enemy: bool = (style == "enemy_acid")
	var fill: Color = Color("#98eb47") if is_enemy else GameConfig.COL_VENOM
	var hi: Color = Color("#e3ffba") if is_enemy else GameConfig.COL_VENOM_BRIGHT
	var r: float = radius
	draw_circle(Vector2.ZERO, r + 3.0, GameConfig.COL_OUTLINE)
	draw_circle(Vector2.ZERO, r, fill)
	draw_circle(Vector2(-r * 0.26, -r * 0.26), r * 0.38, hi)
	draw_circle(Vector2(r * 0.25, r * 0.28), r * 0.20, GameConfig.COL_VENOM_DARK)


func _draw_cartoon_pebble() -> void:
	var r: float = radius
	var spin: float = _age * 12.0
	var base_pts: Array[Vector2] = [
		Vector2(r * 1.12, -r * 0.22),
		Vector2(r * 0.35, -r * 1.05),
		Vector2(-r * 0.95, -r * 0.55),
		Vector2(-r * 0.85, r * 0.72),
		Vector2(r * 0.45, r * 0.95),
	]
	var pts: PackedVector2Array = PackedVector2Array()
	for pt in base_pts:
		pts.append(pt.rotated(spin))
	draw_colored_polygon(pts, Color("#856347"))
	draw_circle(Vector2(-r * 0.2, -r * 0.2).rotated(spin), r * 0.34, Color("#b59272"))
	var cp: PackedVector2Array = pts.duplicate()
	cp.append(pts[0])
	draw_polyline(cp, GameConfig.COL_OUTLINE, 3.0, true)
