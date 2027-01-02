class_name ShopAndModals
extends Control

signal buy_offer_requested(offer_id: String)
signal sell_weapon_requested(uid: int)
signal reroll_requested
signal next_wave_or_ready_requested
signal resume_requested
signal open_pause_settings_requested
signal return_to_menu_confirmed
signal continue_solo_requested
signal retry_run_requested

var _shop_root: Control = null
var _pause_root: Control = null
var _confirm_root: Control = null
var _disconnect_root: Control = null
var _gameover_root: Control = null

var _last_shop_data: Dictionary = {}
var _last_gameover_stats: Dictionary = {}


func _ready() -> void:
	UiTheme.set_full_rect(self)
	Localization.language_changed.connect(_on_lang_changed)
	visible = false


func _on_lang_changed(_lang: String) -> void:
	Localization.apply_layout_direction(self)
	if is_instance_valid(_shop_root) and _shop_root.visible:
		show_shop(_last_shop_data)
	elif is_instance_valid(_pause_root) and _pause_root.visible:
		show_pause()
	elif is_instance_valid(_gameover_root) and _gameover_root.visible:
		show_game_over(_last_gameover_stats)


func hide_all() -> void:
	for ch in get_children():
		ch.queue_free()
	_shop_root = null
	_pause_root = null
	_confirm_root = null
	_disconnect_root = null
	_gameover_root = null
	visible = false


# ==============================================================================
# 1. CAVERN SHOP (Weapons, Mergers, Evolutions, Upgrades, Relics, Cursed Deals!)
# ==============================================================================
func show_shop(data: Dictionary) -> void:
	_last_shop_data = data.duplicate(true)
	hide_all()
	visible = true
	UiTheme.set_full_rect(self)
	Localization.apply_layout_direction(self)

	var bg: ColorRect = ColorRect.new()
	bg.color = Color(0.06, 0.05, 0.09, 0.84)
	Localization.apply_layout_direction(bg)
	add_child(bg)
	UiTheme.set_full_rect(bg)
	_shop_root = bg

	var margin: MarginContainer = MarginContainer.new()
	margin.add_theme_constant_override("margin_left", 36)
	margin.add_theme_constant_override("margin_right", 36)
	margin.add_theme_constant_override("margin_top", 22)
	margin.add_theme_constant_override("margin_bottom", 22)
	bg.add_child(margin)
	UiTheme.set_full_rect(margin)

	var panel: PanelContainer = PanelContainer.new()
	panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	UiTheme.style_panel(panel, GameConfig.COL_PANEL_BG, GameConfig.COL_OUTLINE, 4, 18, 22, 16)
	margin.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_theme_constant_override("separation", 12)
	panel.add_child(vbox)

	var shards: int = int(data.get("shards", 0))
	var next_wave: int = int(data.get("next_wave", 2))
	var owned_weapons: Array = data.get("owned_weapons", [])
	var offers: Array = data.get("offers", [])
	var reroll_cost: int = int(data.get("reroll_cost", 12))
	var is_coop: bool = bool(data.get("is_coop", false))
	var local_ready: bool = bool(data.get("local_ready", false))
	var friend_ready: bool = bool(data.get("friend_ready", false))
	var slots_full: bool = owned_weapons.size() >= GameConfig.PLAYER_MAX_WEAPONS

	# Header: Title + Weapons count + Shards pill
	var header: HBoxContainer = HBoxContainer.new()
	header.add_theme_constant_override("separation", 12)
	vbox.add_child(header)
	header.add_child(UiTheme.make_label(Localization.tr_key("shop_title"), 26, GameConfig.COL_WARM_BONE, UiTheme.align_start()))
	header.add_child(UiTheme.make_label(Localization.tr_fmt("shop_weapons_fmt", [owned_weapons.size(), GameConfig.PLAYER_MAX_WEAPONS]), 17, GameConfig.COL_MUTED_BONE))
	var hsp: Control = Control.new()
	hsp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(hsp)

	var sh_pill: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(sh_pill, Color("#332718"), GameConfig.COL_AMBER_GOLD, 3, 10, 12, 5)
	header.add_child(sh_pill)
	var sh_hb: HBoxContainer = HBoxContainer.new()
	sh_hb.add_theme_constant_override("separation", 6)
	sh_pill.add_child(sh_hb)
	var sh_ic: TextureRect = TextureRect.new()
	sh_ic.texture = UiTheme.load_tex("res://assets/icons/shard.svg")
	sh_ic.custom_minimum_size = Vector2(22.0, 22.0)
	sh_ic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	sh_hb.add_child(sh_ic)
	sh_hb.add_child(UiTheme.make_label(str(shards), 20, GameConfig.COL_AMBER_BRIGHT))

	# Owned Weapons Strip (centered, tap to sell if > 1 weapon)
	var strip: HBoxContainer = HBoxContainer.new()
	strip.alignment = BoxContainer.ALIGNMENT_CENTER
	strip.add_theme_constant_override("separation", 8)
	vbox.add_child(strip)
	for ow in owned_weapons:
		var wid: String = str(ow["weapon_id"])
		var tier: int = int(ow["tier"])
		var evo: bool = bool(ow.get("evolved", false))
		var evo_id: String = str(ow.get("evolution_id", ""))
		var uid: int = int(ow["uid"])
		var def: Dictionary = GameData.WEAPONS[wid]
		var refund: int = maxi(8, roundi(float(def["base_cost"]) * float(tier) * 0.45))

		var chip: PanelContainer = PanelContainer.new()
		var border_col: Color = GameConfig.COL_EVOLVED_BORDER if evo else GameConfig.TIER_COLORS[clampi(tier - 1, 0, 3)]
		UiTheme.style_panel(chip, Color("#34283e") if evo else GameConfig.COL_PANEL_INNER, border_col, 3, 10, 8, 5)
		strip.add_child(chip)

		var ch_hb: HBoxContainer = HBoxContainer.new()
		ch_hb.add_theme_constant_override("separation", 6)
		chip.add_child(ch_hb)

		var ic: TextureRect = TextureRect.new()
		ic.texture = UiTheme.load_tex(str(def["sprite"]))
		ic.custom_minimum_size = Vector2(30.0, 30.0)
		ic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		ic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		ch_hb.add_child(ic)

		var name_txt: String = Localization.tr_key("evo_%s" % evo_id) if evo else "%s T%d" % [Localization.tr_key("weapon_%s" % wid), tier]
		ch_hb.add_child(UiTheme.make_label(name_txt, 13, GameConfig.COL_AMBER_BRIGHT if evo else GameConfig.COL_WARM_BONE))

		if owned_weapons.size() > 1:
			var sell_b: Button = Button.new()
			sell_b.text = Localization.tr_fmt("shop_sell_fmt", [refund])
			UiTheme.style_button(sell_b, Color("#4a222b"), Color("#692f3c"), GameConfig.COL_OUTLINE, 12)
			sell_b.pressed.connect(func() -> void:
				AudioManager.play_sfx("ui_click")
				sell_weapon_requested.emit(uid)
			)
			ch_hb.add_child(sell_b)

	# 4 Shop Offer Cards Row (centered, balanced comfortable widths)
	var cards_row: HBoxContainer = HBoxContainer.new()
	cards_row.alignment = BoxContainer.ALIGNMENT_CENTER
	cards_row.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cards_row.size_flags_vertical = Control.SIZE_EXPAND_FILL
	cards_row.add_theme_constant_override("separation", 14)
	vbox.add_child(cards_row)

	for offer in offers:
		cards_row.add_child(_build_offer_card(offer, shards, owned_weapons, slots_full))

	# Footer: Reroll + Next Wave / Ready
	var footer: HBoxContainer = HBoxContainer.new()
	footer.add_theme_constant_override("separation", 14)
	vbox.add_child(footer)

	var reroll_btn: Button = Button.new()
	reroll_btn.text = Localization.tr_fmt("shop_reroll_fmt", [reroll_cost])
	reroll_btn.custom_minimum_size = Vector2(180.0, 48.0)
	reroll_btn.disabled = shards < reroll_cost
	UiTheme.style_button(reroll_btn, Color("#3a3245"), Color("#4f445e"), GameConfig.COL_OUTLINE, 18)
	reroll_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		reroll_requested.emit()
	)
	footer.add_child(reroll_btn)

	if is_coop and friend_ready:
		footer.add_child(UiTheme.make_label(Localization.tr_key("shop_friend_ready"), 17, GameConfig.COL_STAT_POS))

	var fsp: Control = Control.new()
	fsp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	footer.add_child(fsp)

	var next_btn: Button = Button.new()
	next_btn.custom_minimum_size = Vector2(260.0, 50.0)
	if is_coop:
		next_btn.text = Localization.tr_key("shop_ready_waiting" if local_ready else "shop_ready")
		UiTheme.style_button(next_btn, Color("#2f5938") if local_ready else GameConfig.COL_FUNGAL_CRIMSON, GameConfig.COL_FUNGAL_CRIMSON_HI, GameConfig.COL_OUTLINE, 20)
	else:
		var is_ch: bool = (next_wave >= 5 and next_wave % 5 == 0)
		next_btn.text = Localization.tr_fmt("shop_challenge_wave_fmt" if is_ch else "shop_next_wave_fmt", [next_wave])
		UiTheme.style_button(next_btn, GameConfig.COL_FUNGAL_CRIMSON, GameConfig.COL_FUNGAL_CRIMSON_HI, GameConfig.COL_OUTLINE, 21)
	next_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		next_wave_or_ready_requested.emit()
	)
	footer.add_child(next_btn)


func _build_offer_card(offer: Dictionary, shards: int, owned_weapons: Array, slots_full: bool) -> PanelContainer:
	var kind: String = str(offer["kind"])
	var item_id: String = str(offer["item_id"])
	var cost: int = int(offer["cost"])
	var bought: bool = bool(offer.get("purchased", false))
	var tier: int = int(offer.get("tier", 1))
	var offer_id: String = str(offer["offer_id"])

	var is_cursed: bool = (kind == "cursed")
	var is_relic: bool = (kind == "relic")
	var bg_col: Color = GameConfig.COL_CURSED_BG if is_cursed else (Color("#253038") if is_relic else GameConfig.COL_PANEL_INNER)
	var border_col: Color = GameConfig.COL_CURSED_BORDER if is_cursed else (GameConfig.COL_AMBER_GOLD if is_relic else GameConfig.COL_OUTLINE)
	if kind == "weapon" and tier >= 2:
		border_col = GameConfig.TIER_COLORS[clampi(tier - 1, 0, 3)]

	var card: PanelContainer = PanelContainer.new()
	card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	card.size_flags_vertical = Control.SIZE_EXPAND_FILL
	card.custom_minimum_size = Vector2(220.0, 260.0)
	UiTheme.style_panel(card, bg_col, border_col, 4 if is_cursed else 3, 14, 14, 12)

	var cv: VBoxContainer = VBoxContainer.new()
	cv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cv.size_flags_vertical = Control.SIZE_EXPAND_FILL
	cv.add_theme_constant_override("separation", 7)
	card.add_child(cv)

	var tag_txt: String = ""
	var tag_col: Color = GameConfig.COL_MUTED_BONE
	var title_txt: String = ""
	var icon_path: String = ""
	var lines: Array[Dictionary] = []

	if kind == "weapon":
		var def: Dictionary = GameData.WEAPONS[item_id]
		var is_melee: bool = str(def["kind"]) == "melee"
		tag_txt = "%s · %s" % [Localization.tr_key("shop_melee_tag" if is_melee else "shop_ranged_tag"), Localization.tr_fmt("shop_tier_fmt", [tier])]
		tag_col = GameConfig.TIER_COLORS[clampi(tier - 1, 0, 3)]
		title_txt = Localization.tr_key("weapon_%s" % item_id)
		icon_path = str(def["sprite"])
		var dmg: int = GameData.get_weapon_tier_damage(item_id, tier)
		var cd: float = GameData.get_weapon_tier_cooldown(item_id, tier)
		lines.append({"text": Localization.tr_fmt("ws_damage_fmt", [dmg]), "col": GameConfig.COL_STAT_POS})
		lines.append({"text": Localization.tr_fmt("ws_cooldown_fmt", [cd]), "col": GameConfig.COL_WARM_BONE})
		var style_key: String = str(def.get("melee_style", def.get("projectile_style", "spine")))
		lines.append({"text": Localization.tr_key("ws_%s" % style_key), "col": GameConfig.COL_MUTED_BONE})
		var syn_name: String = Localization.tr_key("up_%s_name" % str(def["synergy_upgrade"]))
		lines.append({"text": Localization.tr_fmt("evo_ready_hint", [syn_name]), "col": GameConfig.COL_AMBER_BRIGHT})
	elif kind == "upgrade":
		var udef: Dictionary = GameData.get_upgrade_def(item_id)
		tag_txt = Localization.tr_key("shop_upgrade_tag")
		tag_col = udef.get("accent", GameConfig.COL_AMBER_BRIGHT)
		title_txt = Localization.tr_key("up_%s_name" % item_id)
		icon_path = str(udef.get("sprite", ""))
		lines.append({"text": Localization.tr_key("up_%s_pos" % item_id), "col": GameConfig.COL_STAT_POS})
		if bool(udef.get("has_neg", false)):
			lines.append({"text": Localization.tr_key("up_%s_neg" % item_id), "col": GameConfig.COL_STAT_NEG})
	elif kind == "relic":
		var rdef: Dictionary = GameData.get_relic_def(item_id)
		tag_txt = Localization.tr_key("relic_tag")
		tag_col = GameConfig.COL_AMBER_BRIGHT
		title_txt = Localization.tr_key("relic_%s_name" % item_id)
		icon_path = str(rdef.get("icon", ""))
		lines.append({"text": Localization.tr_key("relic_%s_desc" % item_id), "col": GameConfig.COL_STAT_POS})
	elif kind == "cursed":
		var cdef: Dictionary = GameData.get_cursed_def(item_id)
		tag_txt = Localization.tr_key("cursed_tag")
		tag_col = GameConfig.COL_FUNGAL_CRIMSON_HI
		title_txt = Localization.tr_key("cursed_%s_name" % item_id)
		icon_path = str(cdef.get("icon", ""))
		lines.append({"text": Localization.tr_key("cursed_%s_pos" % item_id), "col": GameConfig.COL_STAT_POS})
		lines.append({"text": Localization.tr_key("cursed_%s_neg" % item_id), "col": GameConfig.COL_STAT_NEG})

	cv.add_child(UiTheme.make_label(tag_txt, 13, tag_col))

	var ic: TextureRect = TextureRect.new()
	ic.texture = UiTheme.load_tex(icon_path)
	ic.custom_minimum_size = Vector2(64.0, 64.0)
	ic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	ic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	ic.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	cv.add_child(ic)

	cv.add_child(UiTheme.make_label(title_txt, 18, GameConfig.COL_WARM_BONE))

	for ln in lines:
		var lbl: Label = UiTheme.make_label(str(ln["text"]), 13, ln["col"], HORIZONTAL_ALIGNMENT_CENTER, false)
		lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		cv.add_child(lbl)

	var sp: Control = Control.new()
	sp.size_flags_vertical = Control.SIZE_EXPAND_FILL
	cv.add_child(sp)

	var can_merge: bool = false
	if kind == "weapon" and tier < 4:
		for ow in owned_weapons:
			if str(ow["weapon_id"]) == item_id and int(ow["tier"]) == tier:
				can_merge = true
				break

	var btn: Button = Button.new()
	btn.custom_minimum_size = Vector2(0.0, 42.0)
	if bought:
		btn.text = Localization.tr_key("shop_bought")
		btn.disabled = true
		UiTheme.style_button(btn, Color("#2f4a32"), Color("#2f4a32"), GameConfig.COL_OUTLINE, 15)
	elif kind == "weapon" and slots_full and not can_merge:
		btn.text = Localization.tr_key("shop_slots_full")
		btn.disabled = true
		UiTheme.style_button(btn, Color("#2a2430"), Color("#2a2430"), GameConfig.COL_OUTLINE, 15)
	elif shards < cost:
		btn.text = Localization.tr_fmt("shop_need_fmt", [cost])
		btn.disabled = true
		UiTheme.style_button(btn, Color("#2a2430"), Color("#2a2430"), GameConfig.COL_OUTLINE, 15)
	else:
		if kind == "weapon" and slots_full and can_merge:
			btn.text = Localization.tr_fmt("shop_merge_fmt", [tier + 1, cost])
		else:
			btn.text = Localization.tr_fmt("shop_buy_fmt", [cost])
		var b_bg: Color = Color("#6b1d2f") if is_cursed else Color("#6b4b1c")
		var b_hv: Color = Color("#8c273e") if is_cursed else Color("#8f6526")
		UiTheme.style_button(btn, b_bg, b_hv, GameConfig.COL_OUTLINE, 16)
		btn.pressed.connect(func() -> void:
			buy_offer_requested.emit(offer_id)
		)
	cv.add_child(btn)
	return card


# ==============================================================================
# 2. PAUSE MENU + QUICK CONFIRM MAIN MENU DIALOG
# ==============================================================================
func show_pause() -> void:
	hide_all()
	visible = true
	UiTheme.set_full_rect(self)
	Localization.apply_layout_direction(self)

	var bg: ColorRect = ColorRect.new()
	bg.color = Color(0.06, 0.05, 0.09, 0.74)
	Localization.apply_layout_direction(bg)
	add_child(bg)
	UiTheme.set_full_rect(bg)
	_pause_root = bg

	var center: CenterContainer = CenterContainer.new()
	bg.add_child(center)
	UiTheme.set_full_rect(center)

	var panel: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(panel, GameConfig.COL_PANEL_BG, GameConfig.COL_OUTLINE, 4, 18, 30, 22)
	panel.custom_minimum_size = Vector2(380.0, 0.0)
	center.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 12)
	panel.add_child(vbox)

	vbox.add_child(UiTheme.make_label(Localization.tr_key("pause_title"), 30, GameConfig.COL_WARM_BONE))

	var res_btn: Button = Button.new()
	res_btn.text = Localization.tr_key("pause_resume")
	res_btn.custom_minimum_size = Vector2(0.0, 48.0)
	UiTheme.style_button(res_btn, GameConfig.COL_FUNGAL_CRIMSON, GameConfig.COL_FUNGAL_CRIMSON_HI, GameConfig.COL_OUTLINE, 20)
	res_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		resume_requested.emit()
	)
	vbox.add_child(res_btn)

	var set_btn: Button = Button.new()
	set_btn.text = Localization.tr_key("pause_settings")
	set_btn.custom_minimum_size = Vector2(0.0, 46.0)
	UiTheme.style_button(set_btn, Color("#322b3b"), Color("#453b52"), GameConfig.COL_OUTLINE, 19)
	set_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		hide_all()
		open_pause_settings_requested.emit()
	)
	vbox.add_child(set_btn)

	var menu_btn: Button = Button.new()
	menu_btn.text = Localization.tr_key("pause_main_menu")
	menu_btn.custom_minimum_size = Vector2(0.0, 46.0)
	UiTheme.style_button(menu_btn, Color("#4a222b"), Color("#632d39"), GameConfig.COL_OUTLINE, 19)
	menu_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		_show_leave_confirm()
	)
	vbox.add_child(menu_btn)


func _show_leave_confirm() -> void:
	if is_instance_valid(_confirm_root):
		_confirm_root.queue_free()
	var overlay: ColorRect = ColorRect.new()
	overlay.color = Color(0.04, 0.03, 0.06, 0.80)
	Localization.apply_layout_direction(overlay)
	add_child(overlay)
	UiTheme.set_full_rect(overlay)
	_confirm_root = overlay

	var center: CenterContainer = CenterContainer.new()
	overlay.add_child(center)
	UiTheme.set_full_rect(center)

	var panel: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(panel, GameConfig.COL_PANEL_BG, GameConfig.COL_FUNGAL_CRIMSON_HI, 4, 16, 26, 20)
	panel.custom_minimum_size = Vector2(410.0, 0.0)
	center.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 12)
	panel.add_child(vbox)
	vbox.add_child(UiTheme.make_label(Localization.tr_key("pause_confirm_title"), 24, GameConfig.COL_WARM_BONE))
	var body: Label = UiTheme.make_label(Localization.tr_key("pause_confirm_body"), 16, GameConfig.COL_MUTED_BONE, HORIZONTAL_ALIGNMENT_CENTER, false)
	body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	vbox.add_child(body)

	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	vbox.add_child(row)

	var cancel_btn: Button = Button.new()
	cancel_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cancel_btn.text = Localization.tr_key("pause_confirm_cancel")
	UiTheme.style_button(cancel_btn, Color("#322b3b"), Color("#453b52"), GameConfig.COL_OUTLINE, 18)
	cancel_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		overlay.queue_free()
	)
	row.add_child(cancel_btn)

	var leave_btn: Button = Button.new()
	leave_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	leave_btn.text = Localization.tr_key("pause_confirm_leave")
	UiTheme.style_button(leave_btn, GameConfig.COL_FUNGAL_CRIMSON, GameConfig.COL_FUNGAL_CRIMSON_HI, GameConfig.COL_OUTLINE, 18)
	leave_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		return_to_menu_confirmed.emit()
	)
	row.add_child(leave_btn)


# ==============================================================================
# 3. CO-OP DISCONNECT MODAL
# ==============================================================================
func show_coop_disconnect() -> void:
	hide_all()
	visible = true
	UiTheme.set_full_rect(self)
	Localization.apply_layout_direction(self)

	var bg: ColorRect = ColorRect.new()
	bg.color = Color(0.05, 0.04, 0.08, 0.80)
	Localization.apply_layout_direction(bg)
	add_child(bg)
	UiTheme.set_full_rect(bg)
	_disconnect_root = bg

	var center: CenterContainer = CenterContainer.new()
	bg.add_child(center)
	UiTheme.set_full_rect(center)

	var panel: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(panel, GameConfig.COL_PANEL_BG, GameConfig.COL_AMBER_GOLD, 4, 16, 28, 22)
	panel.custom_minimum_size = Vector2(400.0, 0.0)
	center.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 14)
	panel.add_child(vbox)
	vbox.add_child(UiTheme.make_label(Localization.tr_key("coop_disconnect_title"), 24, GameConfig.COL_AMBER_BRIGHT))

	var solo_btn: Button = Button.new()
	solo_btn.text = Localization.tr_key("coop_continue_solo")
	UiTheme.style_button(solo_btn, Color("#2f5938"), Color("#3e7349"), GameConfig.COL_OUTLINE, 19)
	solo_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		continue_solo_requested.emit()
	)
	vbox.add_child(solo_btn)

	var menu_btn: Button = Button.new()
	menu_btn.text = Localization.tr_key("pause_main_menu")
	UiTheme.style_button(menu_btn, Color("#322b3b"), Color("#453b52"), GameConfig.COL_OUTLINE, 19)
	menu_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		return_to_menu_confirmed.emit()
	)
	vbox.add_child(menu_btn)


# ==============================================================================
# 4. GAME OVER SUMMARY SCREEN
# ==============================================================================
func show_game_over(stats: Dictionary) -> void:
	_last_gameover_stats = stats.duplicate(true)
	hide_all()
	visible = true
	UiTheme.set_full_rect(self)
	Localization.apply_layout_direction(self)

	var bg: ColorRect = ColorRect.new()
	bg.color = Color(0.06, 0.04, 0.07, 0.84)
	Localization.apply_layout_direction(bg)
	add_child(bg)
	UiTheme.set_full_rect(bg)
	_gameover_root = bg

	var center: CenterContainer = CenterContainer.new()
	bg.add_child(center)
	UiTheme.set_full_rect(center)

	var panel: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(panel, GameConfig.COL_PANEL_BG, GameConfig.COL_FUNGAL_CRIMSON_HI, 4, 18, 30, 22)
	panel.custom_minimum_size = Vector2(520.0, 0.0)
	center.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 12)
	panel.add_child(vbox)

	vbox.add_child(UiTheme.make_label(Localization.tr_key("gameover_title"), 34, GameConfig.COL_FUNGAL_CRIMSON_HI))

	var grid: GridContainer = GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 14)
	grid.add_theme_constant_override("v_separation", 8)
	vbox.add_child(grid)

	var secs: int = int(stats.get("time_survived", 0))
	var time_str: String = "%d:%02d" % [int(secs / 60), secs % 60]
	for pair in [
		[Localization.tr_key("gameover_wave"), str(int(stats.get("wave", 1)))],
		[Localization.tr_key("gameover_time"), time_str],
		[Localization.tr_key("gameover_kills"), str(int(stats.get("kills", 0)))],
		[Localization.tr_key("gameover_elites"), str(int(stats.get("elites", 0)))],
	]:
		var cell: PanelContainer = PanelContainer.new()
		cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		UiTheme.style_panel(cell, GameConfig.COL_PANEL_INNER, GameConfig.COL_OUTLINE, 3, 10, 12, 8)
		grid.add_child(cell)
		var cv: VBoxContainer = VBoxContainer.new()
		cell.add_child(cv)
		cv.add_child(UiTheme.make_label(pair[0], 14, GameConfig.COL_MUTED_BONE))
		cv.add_child(UiTheme.make_label(pair[1], 24, GameConfig.COL_WARM_BONE))

	# Golden Spores Earned Banner
	var spore_box: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(spore_box, Color("#332718"), GameConfig.COL_AMBER_GOLD, 3, 12, 16, 10)
	vbox.add_child(spore_box)
	var shb: HBoxContainer = HBoxContainer.new()
	shb.alignment = BoxContainer.ALIGNMENT_CENTER
	shb.add_theme_constant_override("separation", 10)
	spore_box.add_child(shb)
	var gic: TextureRect = TextureRect.new()
	gic.texture = UiTheme.load_tex("res://assets/sprites/golden_spore.png")
	gic.custom_minimum_size = Vector2(34.0, 34.0)
	gic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	shb.add_child(gic)
	shb.add_child(UiTheme.make_label("%s: +%d  (%s: %d)" % [
		Localization.tr_key("gameover_spores_earned"),
		int(stats.get("spores_earned", 0)),
		Localization.tr_key("gameover_spores_total"),
		int(stats.get("spores_total", 0)),
	], 18, GameConfig.COL_AMBER_BRIGHT))

	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	vbox.add_child(row)

	var is_guest: bool = bool(stats.get("is_guest", false))
	var retry_btn: Button = Button.new()
	retry_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	retry_btn.custom_minimum_size = Vector2(0.0, 48.0)
	retry_btn.text = Localization.tr_key("gameover_waiting_host" if is_guest else "gameover_retry")
	retry_btn.disabled = is_guest
	UiTheme.style_button(retry_btn, GameConfig.COL_FUNGAL_CRIMSON, GameConfig.COL_FUNGAL_CRIMSON_HI, GameConfig.COL_OUTLINE, 20)
	retry_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		retry_run_requested.emit()
	)
	row.add_child(retry_btn)

	var menu_btn: Button = Button.new()
	menu_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	menu_btn.custom_minimum_size = Vector2(0.0, 48.0)
	menu_btn.text = Localization.tr_key("gameover_menu")
	UiTheme.style_button(menu_btn, Color("#322b3b"), Color("#453b52"), GameConfig.COL_OUTLINE, 20)
	menu_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		return_to_menu_confirmed.emit()
	)
	row.add_child(menu_btn)
