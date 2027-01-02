extends Node

signal save_updated

const SAVE_PATH: String = "user://save_data.json"

var settings: Dictionary = {
	"lang": "ar",
	"music_volume": 0.75,
	"sfx_volume": 0.85,
	"joystick_mode": "free",
	"touch_size": "normal",
	"screen_shake": true,
	"vibration": true,
	"damage_numbers": true,
	"show_fps": false,
}

var meta: Dictionary = {
	"golden_spores": 0,
	"upgrades": {
		"meta_max_hp": 0,
		"meta_damage": 0,
		"meta_move_speed": 0,
		"meta_start_shards": 0,
		"meta_dash_cd": 0,
		"meta_revive": 0,
	},
	"unlocked_heroes": ["classic"],
	"selected_hero": "classic",
	"selected_weapon": "spine_shooter",
	"selected_danger": 1,
	"max_unlocked_danger": 1,
	"unlocked_relics": [],
}

var challenges: Dictionary = {
	"progress": {},
	"claimed": [],
}


func _ready() -> void:
	load_data()
	Localization.set_language(str(settings.get("lang", "ar")))


func load_data() -> void:
	if not FileAccess.file_exists(SAVE_PATH):
		return
	var file: FileAccess = FileAccess.open(SAVE_PATH, FileAccess.READ)
	if file == null:
		return
	var text: String = file.get_as_text()
	file.close()
	var parsed: Variant = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		return
	var root: Dictionary = parsed as Dictionary
	if root.has("settings") and typeof(root["settings"]) == TYPE_DICTIONARY:
		var s: Dictionary = root["settings"]
		for k in settings.keys():
			if s.has(k):
				settings[k] = s[k]
	if root.has("meta") and typeof(root["meta"]) == TYPE_DICTIONARY:
		var m: Dictionary = root["meta"]
		meta["golden_spores"] = maxi(0, int(m.get("golden_spores", 0)))
		if m.has("upgrades") and typeof(m["upgrades"]) == TYPE_DICTIONARY:
			var ups: Dictionary = m["upgrades"]
			for k in meta["upgrades"].keys():
				if ups.has(k):
					meta["upgrades"][k] = maxi(0, int(ups[k]))
		if m.has("unlocked_heroes") and typeof(m["unlocked_heroes"]) == TYPE_ARRAY:
			var heroes_arr: Array = m["unlocked_heroes"]
			var clean_heroes: Array = ["classic"]
			for h in heroes_arr:
				var hs: String = str(h)
				if GameData.HEROES.has(hs) and not clean_heroes.has(hs):
					clean_heroes.append(hs)
			meta["unlocked_heroes"] = clean_heroes
		var sh: String = str(m.get("selected_hero", "classic"))
		meta["selected_hero"] = sh if (meta["unlocked_heroes"] as Array).has(sh) else "classic"
		var sw: String = str(m.get("selected_weapon", "spine_shooter"))
		meta["selected_weapon"] = sw if GameData.STARTER_WEAPONS.has(sw) else "spine_shooter"
		meta["max_unlocked_danger"] = clampi(int(m.get("max_unlocked_danger", 1)), 1, 5)
		meta["selected_danger"] = clampi(int(m.get("selected_danger", 1)), 1, int(meta["max_unlocked_danger"]))
		if m.has("unlocked_relics") and typeof(m["unlocked_relics"]) == TYPE_ARRAY:
			meta["unlocked_relics"] = m["unlocked_relics"]
	if root.has("challenges") and typeof(root["challenges"]) == TYPE_DICTIONARY:
		var ch: Dictionary = root["challenges"]
		if ch.has("progress") and typeof(ch["progress"]) == TYPE_DICTIONARY:
			challenges["progress"] = ch["progress"]
		if ch.has("claimed") and typeof(ch["claimed"]) == TYPE_ARRAY:
			challenges["claimed"] = ch["claimed"]


func save_data() -> void:
	var payload: Dictionary = {
		"settings": settings,
		"meta": meta,
		"challenges": challenges,
	}
	var file: FileAccess = FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if file != null:
		file.store_string(JSON.stringify(payload, "\t"))
		file.close()
	save_updated.emit()


func update_setting(key: String, value: Variant) -> void:
	settings[key] = value
	if key == "lang":
		Localization.set_language(str(value))
	save_data()


func get_meta_bonuses() -> Dictionary:
	var u: Dictionary = meta["upgrades"]
	return {
		"max_hp_bonus": int(u.get("meta_max_hp", 0)) * 12,
		"damage_mult": 1.0 + float(int(u.get("meta_damage", 0))) * 0.06,
		"move_speed_mult": 1.0 + float(int(u.get("meta_move_speed", 0))) * 0.04,
		"starting_shards": int(u.get("meta_start_shards", 0)) * 15,
		"dash_cd_mult": maxf(0.62, 1.0 - float(int(u.get("meta_dash_cd", 0))) * 0.06),
		"extra_revives": int(u.get("meta_revive", 0)),
	}


func buy_meta_upgrade(meta_id: String) -> bool:
	var u: Dictionary = meta["upgrades"]
	var cur: int = int(u.get(meta_id, 0))
	var cost: int = GameData.get_meta_next_cost(meta_id, cur)
	if cost < 0 or int(meta["golden_spores"]) < cost:
		return false
	meta["golden_spores"] = int(meta["golden_spores"]) - cost
	u[meta_id] = cur + 1
	save_data()
	return true


func unlock_hero(hero_id: String) -> bool:
	if not GameData.HEROES.has(hero_id):
		return false
	var unlocked: Array = meta["unlocked_heroes"]
	if unlocked.has(hero_id):
		meta["selected_hero"] = hero_id
		save_data()
		return true
	var cost: int = int(GameData.HEROES[hero_id]["unlock_cost"])
	if int(meta["golden_spores"]) < cost:
		return false
	meta["golden_spores"] = int(meta["golden_spores"]) - cost
	unlocked.append(hero_id)
	meta["selected_hero"] = hero_id
	save_data()
	return true


func add_golden_spores(amount: int) -> void:
	meta["golden_spores"] = maxi(0, int(meta["golden_spores"]) + amount)
	save_data()


func unlock_next_danger_if_eligible(cleared_wave: int, danger_level: int) -> void:
	if cleared_wave >= 5 and danger_level >= int(meta["max_unlocked_danger"]) and danger_level < 5:
		meta["max_unlocked_danger"] = mini(5, danger_level + 1)
		save_data()


func add_challenge_progress(challenge_id: String, delta: int) -> void:
	var prog: Dictionary = challenges["progress"]
	var cur: int = int(prog.get(challenge_id, 0))
	prog[challenge_id] = cur + delta
	save_data()


func set_challenge_progress_max(challenge_id: String, value: int) -> void:
	var prog: Dictionary = challenges["progress"]
	var cur: int = int(prog.get(challenge_id, 0))
	if value > cur:
		prog[challenge_id] = value
		save_data()


func get_challenge_progress(challenge_id: String) -> int:
	var prog: Dictionary = challenges["progress"]
	return int(prog.get(challenge_id, 0))


func is_challenge_claimed(challenge_id: String) -> bool:
	return (challenges["claimed"] as Array).has(challenge_id)


func claim_challenge(challenge_id: String) -> bool:
	if is_challenge_claimed(challenge_id):
		return false
	for ch in GameData.CHALLENGES:
		if str(ch["id"]) == challenge_id:
			var target: int = int(ch["target"])
			if get_challenge_progress(challenge_id) < target:
				return false
			(challenges["claimed"] as Array).append(challenge_id)
			meta["golden_spores"] = int(meta["golden_spores"]) + int(ch["reward_spores"])
			var relic_id: String = str(ch["unlock_relic"])
			if relic_id != "" and not (meta["unlocked_relics"] as Array).has(relic_id):
				(meta["unlocked_relics"] as Array).append(relic_id)
			save_data()
			return true
	return false
