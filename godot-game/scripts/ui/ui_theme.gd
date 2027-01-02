class_name UiTheme
extends RefCounted

static var _font_bold: Font = null
static var _font_extra: Font = null
static var _tex_cache: Dictionary = {}


static func get_font_bold() -> Font:
	if _font_bold == null:
		_font_bold = load("res://assets/fonts/Tajawal-Bold.ttf") as Font
	return _font_bold


static func get_font_extra() -> Font:
	if _font_extra == null:
		_font_extra = load("res://assets/fonts/Tajawal-ExtraBold.ttf") as Font
	return _font_extra


static func load_tex(path: String) -> Texture2D:
	if path == "":
		return null
	if not _tex_cache.has(path):
		if ResourceLoader.exists(path):
			_tex_cache[path] = load(path)
		else:
			_tex_cache[path] = null
	return _tex_cache[path] as Texture2D


static func make_box(bg: Color, border: Color = GameConfig.COL_OUTLINE, border_w: int = 3, radius: int = 12, pad_x: int = 14, pad_y: int = 10) -> StyleBoxFlat:
	var sb: StyleBoxFlat = StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.border_width_left = border_w
	sb.border_width_right = border_w
	sb.border_width_top = border_w
	sb.border_width_bottom = border_w
	sb.corner_radius_top_left = radius
	sb.corner_radius_top_right = radius
	sb.corner_radius_bottom_left = radius
	sb.corner_radius_bottom_right = radius
	sb.content_margin_left = float(pad_x)
	sb.content_margin_right = float(pad_x)
	sb.content_margin_top = float(pad_y)
	sb.content_margin_bottom = float(pad_y)
	return sb


static func style_button(btn: Button, bg: Color, hover_bg: Color, border: Color = GameConfig.COL_OUTLINE, font_size: int = 20, text_col: Color = GameConfig.COL_WARM_BONE) -> void:
	btn.add_theme_font_override("font", get_font_extra())
	btn.add_theme_font_size_override("font_size", font_size)
	btn.add_theme_color_override("font_color", text_col)
	btn.add_theme_color_override("font_hover_color", Color.WHITE)
	btn.add_theme_color_override("font_pressed_color", text_col)
	btn.add_theme_color_override("font_disabled_color", Color("#877d85"))
	btn.add_theme_color_override("font_outline_color", GameConfig.COL_OUTLINE)
	btn.add_theme_constant_override("outline_size", 4)
	btn.add_theme_stylebox_override("normal", make_box(bg, border, 3, 12, 16, 10))
	btn.add_theme_stylebox_override("hover", make_box(hover_bg, border, 3, 12, 16, 10))
	btn.add_theme_stylebox_override("pressed", make_box(bg.darkened(0.18), border, 3, 12, 16, 10))
	btn.add_theme_stylebox_override("disabled", make_box(Color("#2a2430"), border, 3, 12, 16, 10))
	btn.add_theme_stylebox_override("focus", make_box(hover_bg, GameConfig.COL_WARM_BONE, 3, 12, 16, 10))
	btn.focus_mode = Control.FOCUS_ALL


static func make_label(text: String, font_size: int = 20, color: Color = GameConfig.COL_WARM_BONE, align: HorizontalAlignment = HORIZONTAL_ALIGNMENT_CENTER, extra_bold: bool = true) -> Label:
	var lbl: Label = Label.new()
	lbl.text = text
	lbl.horizontal_alignment = align
	lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	lbl.add_theme_font_override("font", get_font_extra() if extra_bold else get_font_bold())
	lbl.add_theme_font_size_override("font_size", font_size)
	lbl.add_theme_color_override("font_color", color)
	lbl.add_theme_color_override("font_outline_color", GameConfig.COL_OUTLINE)
	lbl.add_theme_constant_override("outline_size", 4)
	return lbl


static func style_panel(panel: PanelContainer, bg: Color = GameConfig.COL_PANEL_BG, border: Color = GameConfig.COL_OUTLINE, border_w: int = 3, radius: int = 16, pad_x: int = 18, pad_y: int = 14) -> void:
	panel.add_theme_stylebox_override("panel", make_box(bg, border, border_w, radius, pad_x, pad_y))
