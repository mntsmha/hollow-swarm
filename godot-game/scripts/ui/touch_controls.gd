class_name TouchControls
extends Control

signal dash_pressed

var joystick_vector: Vector2 = Vector2.ZERO
var dash_cooldown_ratio: float = 1.0

var _joy_touch_id: int = -1
var _dash_touch_id: int = -1
var _joy_origin: Vector2 = Vector2(148.0, 560.0)
var _joy_knob: Vector2 = Vector2(148.0, 560.0)
var _joy_active: bool = false
var _dash_tex: Texture2D = null


func _ready() -> void:
	# Explicitly lock gameplay controls to LTR so Arabic RTL never mirrors thumbstick & dash!
	layout_direction = Control.LAYOUT_DIRECTION_LTR
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_dash_tex = UiTheme.load_tex("res://assets/icons/dash.svg")


func reset_state() -> void:
	_joy_touch_id = -1
	_dash_touch_id = -1
	_joy_active = false
	joystick_vector = Vector2.ZERO
	queue_redraw()


func _is_large() -> bool:
	return str(SaveManager.settings.get("touch_size", "normal")) == "large"


func _is_fixed_mode() -> bool:
	return str(SaveManager.settings.get("joystick_mode", "free")) == "fixed"


func _get_joy_max_radius() -> float:
	return 76.0 if _is_large() else 60.0


func _get_fixed_joy_anchor() -> Vector2:
	var sz: Vector2 = get_viewport_rect().size
	var r: float = _get_joy_max_radius()
	return Vector2(r + 68.0, sz.y - r - 56.0)


func _get_dash_center() -> Vector2:
	var sz: Vector2 = get_viewport_rect().size
	var r: float = _get_dash_radius()
	return Vector2(sz.x - r - 56.0, sz.y - r - 52.0)


func _get_dash_radius() -> float:
	return 56.0 if _is_large() else 46.0


func _input(event: InputEvent) -> void:
	if not visible:
		return

	if event is InputEventScreenTouch:
		var ev: InputEventScreenTouch = event as InputEventScreenTouch
		var pos: Vector2 = ev.position
		var vp: Vector2 = get_viewport_rect().size
		if ev.pressed:
			# Check Dash button on right side
			var dash_c: Vector2 = _get_dash_center()
			var dash_r: float = _get_dash_radius() + 24.0
			if pos.distance_to(dash_c) <= dash_r and _dash_touch_id == -1:
				_dash_touch_id = ev.index
				dash_pressed.emit()
				queue_redraw()
				return

			# Left 58% of screen controls virtual joystick
			if pos.x <= vp.x * 0.58 and _joy_touch_id == -1:
				_joy_touch_id = ev.index
				_joy_active = true
				_joy_origin = _get_fixed_joy_anchor() if _is_fixed_mode() else pos
				_update_joy_knob(pos)
				queue_redraw()
		else:
			if ev.index == _joy_touch_id:
				_joy_touch_id = -1
				_joy_active = false
				joystick_vector = Vector2.ZERO
				_joy_knob = _joy_origin
				queue_redraw()
			elif ev.index == _dash_touch_id:
				_dash_touch_id = -1
				queue_redraw()

	elif event is InputEventScreenDrag:
		var ev: InputEventScreenDrag = event as InputEventScreenDrag
		if ev.index == _joy_touch_id:
			_update_joy_knob(ev.position)
			queue_redraw()


func _update_joy_knob(touch_pos: Vector2) -> void:
	var max_r: float = _get_joy_max_radius()
	var delta_v: Vector2 = touch_pos - _joy_origin
	var len_v: float = delta_v.length()
	if len_v > max_r:
		delta_v = (delta_v / len_v) * max_r
	_joy_knob = _joy_origin + delta_v
	joystick_vector = delta_v / maxf(1.0, max_r)
	if joystick_vector.length() < 0.08:
		joystick_vector = Vector2.ZERO


func get_combined_move_vector() -> Vector2:
	var kb: Vector2 = Input.get_vector("move_left", "move_right", "move_up", "move_down")
	if kb.length_squared() > joystick_vector.length_squared():
		return kb.limit_length(1.0)
	return joystick_vector.limit_length(1.0)


func set_dash_ratio(ratio: float) -> void:
	if absf(ratio - dash_cooldown_ratio) > 0.01:
		dash_cooldown_ratio = clampf(ratio, 0.0, 1.0)
		queue_redraw()


func _draw() -> void:
	var max_r: float = _get_joy_max_radius()
	var joy_pos: Vector2 = _joy_origin if _joy_active else _get_fixed_joy_anchor()
	var knob_pos: Vector2 = _joy_knob if _joy_active else joy_pos
	var show_joy: bool = _joy_active or _is_fixed_mode()

	if show_joy:
		var alpha: float = 0.85 if _joy_active else 0.48
		draw_circle(joy_pos, max_r, Color(0.14, 0.12, 0.18, 0.45 * alpha))
		draw_arc(joy_pos, max_r, 0.0, TAU, 36, Color(0.043, 0.039, 0.047, alpha), 5.0, true)
		draw_arc(joy_pos, max_r - 2.0, 0.0, TAU, 36, Color(0.94, 0.90, 0.82, 0.45 * alpha), 2.2, true)
		var knob_r: float = max_r * 0.42
		draw_circle(knob_pos, knob_r + 3.0, Color(0.043, 0.039, 0.047, alpha))
		draw_circle(knob_pos, knob_r, Color(0.83, 0.57, 0.16, 0.88 * alpha))

	# Circular Dash Medallion bottom-right
	var dc: Vector2 = _get_dash_center()
	var dr: float = _get_dash_radius()
	var ready: bool = dash_cooldown_ratio >= 0.99
	var pressed: bool = _dash_touch_id != -1
	var fill: Color = Color("#b53447") if ready else Color("#2e2738")
	if pressed:
		fill = fill.lightened(0.16)

	draw_circle(dc, dr + 4.0, GameConfig.COL_OUTLINE)
	draw_circle(dc, dr, Color(fill.r, fill.g, fill.b, 0.88))
	draw_arc(dc, dr - 4.0, -PI * 0.5, -PI * 0.5 + TAU * dash_cooldown_ratio, 32, GameConfig.COL_AMBER_BRIGHT if ready else GameConfig.COL_SHIELD_BLUE, 4.5, true)

	if _dash_tex != null:
		var icon_sz: float = dr * 1.08
		draw_texture_rect(_dash_tex, Rect2(dc - Vector2(icon_sz * 0.5, icon_sz * 0.5), Vector2(icon_sz, icon_sz)), false, Color(1, 1, 1, 0.96 if ready else 0.52))
