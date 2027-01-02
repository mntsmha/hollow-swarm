class_name GameCamera
extends Camera2D

const TARGET_ZOOM: float = 1.44
const MIN_ZOOM: float = 1.36
const MAX_ZOOM: float = 1.54

var trauma: float = 0.0
var shake_dir: Vector2 = Vector2.ZERO
var _noise_t: float = 0.0
var _target_pos: Vector2 = GameConfig.ARENA_CENTER
var _look_ahead: Vector2 = Vector2.ZERO


func _ready() -> void:
	position = GameConfig.ARENA_CENTER
	position_smoothing_enabled = false
	enabled = true
	_update_zoom_for_viewport()


func _update_zoom_for_viewport() -> void:
	var vp: Vector2 = get_viewport_rect().size
	if vp.x <= 1.0 or vp.y <= 1.0:
		zoom = Vector2(TARGET_ZOOM, TARGET_ZOOM)
		return
	# Keep characters chunky and crisp across 16:9 and 20:9 mobile landscape screens
	var h_zoom: float = (vp.y / 500.0)
	var w_zoom: float = (vp.x / 890.0)
	var z: float = clampf(minf(h_zoom, w_zoom * 1.08), MIN_ZOOM, MAX_ZOOM)
	zoom = Vector2(z, z)


func set_follow_target(pos: Vector2, velocity_hint: Vector2 = Vector2.ZERO) -> void:
	_target_pos = pos
	if velocity_hint.length_squared() > 16.0:
		_look_ahead = _look_ahead.lerp(velocity_hint.normalized() * 34.0, 0.08)
	else:
		_look_ahead = _look_ahead.lerp(Vector2.ZERO, 0.08)


func snap_to(pos: Vector2) -> void:
	_update_zoom_for_viewport()
	_target_pos = pos
	_look_ahead = Vector2.ZERO
	position = _clamped_camera_pos(pos)
	offset = Vector2.ZERO


func add_trauma(amount: float, dir: Vector2 = Vector2.ZERO) -> void:
	if not bool(SaveManager.settings.get("screen_shake", true)):
		return
	trauma = minf(1.0, trauma + amount)
	if dir.length_squared() > 0.01:
		shake_dir = dir.normalized() * minf(1.0, amount * 2.5)


func _process(delta: float) -> void:
	var dt: float = minf(delta, 0.05)
	_update_zoom_for_viewport()
	var desired: Vector2 = _clamped_camera_pos(_target_pos + _look_ahead)
	var follow_t: float = 1.0 - exp(-9.0 * dt)
	position = position.lerp(desired, follow_t)

	if trauma > 0.001 and bool(SaveManager.settings.get("screen_shake", true)):
		_noise_t += dt * 42.0
		var shake_mag: float = trauma * trauma * 16.0
		var ox: float = sin(_noise_t * 1.9) * cos(_noise_t * 0.7) * shake_mag + shake_dir.x * 8.0 * trauma
		var oy: float = cos(_noise_t * 2.3) * sin(_noise_t * 0.9) * shake_mag + shake_dir.y * 8.0 * trauma
		offset = Vector2(ox, oy)
		trauma = maxf(0.0, trauma - dt * 2.4)
		shake_dir = shake_dir.lerp(Vector2.ZERO, 1.0 - exp(-12.0 * dt))
	else:
		trauma = 0.0
		offset = offset.lerp(Vector2.ZERO, 1.0 - exp(-18.0 * dt))


func _clamped_camera_pos(pos: Vector2) -> Vector2:
	var vp: Vector2 = get_viewport_rect().size / zoom
	var half_w: float = vp.x * 0.5
	var half_h: float = vp.y * 0.5
	# Frame generous rocky cave walls around the arena boundary so zero empty void ever appears
	var wall_peek_x: float = 128.0
	var wall_peek_y: float = 112.0
	var min_x: float = GameConfig.ARENA_LEFT - wall_peek_x + half_w
	var max_x: float = GameConfig.ARENA_RIGHT + wall_peek_x - half_w
	var min_y: float = GameConfig.ARENA_TOP - wall_peek_y + half_h
	var max_y: float = GameConfig.ARENA_BOTTOM + wall_peek_y - half_h
	var cx: float = GameConfig.ARENA_CENTER.x if min_x >= max_x else clampf(pos.x, min_x, max_x)
	var cy: float = GameConfig.ARENA_CENTER.y if min_y >= max_y else clampf(pos.y, min_y, max_y)
	return Vector2(cx, cy)
