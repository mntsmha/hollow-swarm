class_name XpGem
extends Node2D

var xp_value: int = 7
var shard_value: int = 1
var tier: String = "small" # small, medium, large, golden
var velocity: Vector2 = Vector2.ZERO
var magnetized: bool = false
var alive: bool = true
var age: float = 0.0
var bob_seed: float = 0.0


func configure(pos: Vector2, p_xp: int, p_shards: int, p_tier: String = "small") -> void:
	global_position = pos
	xp_value = p_xp
	shard_value = p_shards
	tier = p_tier
	bob_seed = randf() * TAU
	var burst_ang: float = randf() * TAU
	velocity = Vector2(cos(burst_ang), sin(burst_ang)) * randf_range(55.0, 125.0)
	z_index = 4
	queue_redraw()


func step_gem(dt: float, players: Array, arena: ArenaManager) -> PlayerActor:
	if not alive:
		return null
	age += dt

	var nearest: PlayerActor = null
	var nearest_dist_sq: float = INF
	for p in players:
		if not is_instance_valid(p) or not p.is_alive() or p.is_clone:
			continue
		var d_sq: float = global_position.distance_squared_to(p.global_position)
		var mag_r: float = p.get_magnet_radius()
		if d_sq <= mag_r * mag_r and d_sq < nearest_dist_sq:
			nearest_dist_sq = d_sq
			nearest = p

	if nearest != null:
		magnetized = true
		var dir: Vector2 = (nearest.global_position - global_position).normalized()
		velocity = velocity.lerp(dir * 540.0, 1.0 - exp(-12.0 * dt))
	else:
		velocity *= exp(-7.0 * dt)

	global_position += velocity * dt
	if arena != null:
		global_position = arena.clamp_to_arena(global_position, 12.0)

	# Check pickup
	for p in players:
		if not is_instance_valid(p) or not p.is_alive() or p.is_clone:
			continue
		if global_position.distance_squared_to(p.global_position) <= GameConfig.PLAYER_PICKUP_RADIUS * GameConfig.PLAYER_PICKUP_RADIUS:
			alive = false
			return p

	queue_redraw()
	return null


func _draw() -> void:
	var bob: float = sin(age * 4.5 + bob_seed) * 2.2
	var r: float = 6.5 if tier == "small" else (8.5 if tier == "medium" else 11.0)
	var fill_col: Color = GameConfig.COL_AMBER_GOLD if tier != "golden" else Color("#ffe066")
	var hi_col: Color = GameConfig.COL_AMBER_BRIGHT if tier != "golden" else Color("#fff7c2")

	var poly: PackedVector2Array = PackedVector2Array([
		Vector2(0.0, -r * 1.25 + bob),
		Vector2(r * 0.9, bob),
		Vector2(0.0, r * 1.25 + bob),
		Vector2(-r * 0.9, bob),
	])
	draw_colored_polygon(poly, fill_col)
	var facet: PackedVector2Array = PackedVector2Array([
		Vector2(0.0, -r * 1.05 + bob),
		Vector2(r * 0.55, bob),
		Vector2(0.0, bob),
	])
	draw_colored_polygon(facet, hi_col)
	var closed: PackedVector2Array = poly.duplicate()
	closed.append(poly[0])
	draw_polyline(closed, GameConfig.COL_OUTLINE, 2.6, true)
