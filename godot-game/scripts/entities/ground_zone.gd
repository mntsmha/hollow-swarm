class_name GroundZone
extends Node2D

# Unified ground tactical zones:
# - "toxic_spore": Swift Spore dash cloud / Spore Burst relic / Plague Scepter burst (damages enemies)
# - "magma_patch": Evolved Magma Cannon burning pool (damages enemies)
# - "dash_mine": Dash Mines relic proximity explosive fungal mine (detonates on enemy proximity!)
# - "enemy_acid": Acid Spitter puddle (damages players)

var zone_kind: String = "toxic_spore"
var radius: float = 44.0
var damage: int = 12
var lifetime: float = 3.0
var max_lifetime: float = 3.0
var tick_interval: float = 0.40
var tick_timer: float = 0.05
var alive: bool = true
var armed_timer: float = 0.25
var _pulse_t: float = 0.0


func configure(pos: Vector2, p_kind: String, p_radius: float, p_damage: int, p_lifetime: float) -> void:
	global_position = pos
	zone_kind = p_kind
	radius = p_radius
	damage = p_damage
	lifetime = p_lifetime
	max_lifetime = p_lifetime
	z_index = 2
	if zone_kind == "dash_mine":
		armed_timer = 0.22
		tick_timer = 0.0
	else:
		tick_interval = 0.38 if zone_kind == "magma_patch" else 0.42
		tick_timer = 0.08
	queue_redraw()


func step_zone(dt: float) -> Dictionary:
	if not alive:
		return {"tick": false, "detonate_check": false}
	_pulse_t += dt
	lifetime -= dt
	if lifetime <= 0.0:
		alive = false
		return {"tick": false, "detonate_check": false}

	queue_redraw()
	if zone_kind == "dash_mine":
		if armed_timer > 0.0:
			armed_timer -= dt
			return {"tick": false, "detonate_check": false}
		return {"tick": false, "detonate_check": true}

	tick_timer -= dt
	if tick_timer <= 0.0:
		tick_timer = tick_interval
		return {"tick": true, "detonate_check": false}
	return {"tick": false, "detonate_check": false}


func _draw() -> void:
	var fade: float = clampf(lifetime / minf(0.55, max_lifetime), 0.0, 1.0)
	if zone_kind == "dash_mine":
		var pulse: float = 0.5 + 0.5 * sin(_pulse_t * 10.0)
		draw_circle(Vector2.ZERO, radius, Color(0.85, 0.22, 0.28, 0.14 * fade))
		draw_arc(Vector2.ZERO, radius, 0.0, TAU, 24, Color(0.95, 0.35, 0.38, 0.55 * fade), 2.2, true)
		draw_circle(Vector2.ZERO, 13.0, GameConfig.COL_OUTLINE)
		draw_circle(Vector2.ZERO, 9.5, GameConfig.COL_FUNGAL_CRIMSON)
		draw_circle(Vector2.ZERO, 4.2 + pulse * 1.6, GameConfig.COL_AMBER_BRIGHT)
	elif zone_kind == "magma_patch":
		draw_circle(Vector2.ZERO, radius, Color(0.85, 0.30, 0.10, 0.48 * fade))
		draw_circle(Vector2(radius * 0.15, -radius * 0.1), radius * 0.58, Color(1.0, 0.68, 0.20, 0.62 * fade))
		draw_arc(Vector2.ZERO, radius, 0.0, TAU, 24, Color(GameConfig.COL_OUTLINE.r, GameConfig.COL_OUTLINE.g, GameConfig.COL_OUTLINE.b, 0.72 * fade), 3.0, true)
	elif zone_kind == "enemy_acid":
		draw_circle(Vector2.ZERO, radius, Color(0.42, 0.77, 0.23, 0.42 * fade))
		draw_circle(Vector2(-radius * 0.15, radius * 0.08), radius * 0.52, Color(0.65, 0.91, 0.38, 0.48 * fade))
		draw_arc(Vector2.ZERO, radius, 0.0, TAU, 22, Color(GameConfig.COL_OUTLINE.r, GameConfig.COL_OUTLINE.g, GameConfig.COL_OUTLINE.b, 0.65 * fade), 2.8, true)
	else:
		# Subtle soft organic ground ring beneath GPUParticles2D spore clouds (NOT harsh opaque circles!)
		draw_circle(Vector2.ZERO, radius * 0.86, Color(0.48, 0.34, 0.78, 0.18 * fade))
		draw_arc(Vector2.ZERO, radius * 0.88, 0.0, TAU, 24, Color(0.65, 0.91, 0.40, 0.28 * fade), 2.2, true)
