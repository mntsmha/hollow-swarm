extends Node

signal language_changed(lang: String)

var current_lang: String = "ar"


func set_language(lang: String) -> void:
	var target: String = "en" if lang == "en" else "ar"
	if target == current_lang:
		return
	current_lang = target
	language_changed.emit(current_lang)


func is_rtl() -> bool:
	return current_lang == "ar"


func tr_key(key: String) -> String:
	var bundle: Dictionary = Translations.DATA.get(current_lang, Translations.DATA["ar"])
	if bundle.has(key):
		return str(bundle[key])
	var fallback: Dictionary = Translations.DATA["en"]
	return str(fallback.get(key, key))


func tr_fmt(key: String, args: Array) -> String:
	var pattern: String = tr_key(key)
	return pattern % args


func apply_layout_direction(ctrl: Control) -> void:
	if ctrl == null:
		return
	ctrl.layout_direction = Control.LAYOUT_DIRECTION_RTL if is_rtl() else Control.LAYOUT_DIRECTION_LTR
