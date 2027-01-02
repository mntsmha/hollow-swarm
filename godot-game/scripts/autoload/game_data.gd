extends Node

const TIER_DAMAGE_MULT: Array[float] = [1.0, 1.32, 1.72, 2.25]
const TIER_COOLDOWN_MULT: Array[float] = [1.0, 0.94, 0.87, 0.80]
const TIER_COST_MULT: Array[float] = [1.0, 1.9, 3.25, 4.9]

const HEROES: Dictionary = {
	"classic": {
		"id": "classic",
		"unlock_cost": 0,
		"max_hp_bonus": 0,
		"damage_resist": 0.0,
		"move_speed_mult": 1.0,
		"dash_cooldown_mult": 1.0,
		"toxic_dash": false,
		"accent": Color("#b53447"),
		"portrait": "res://assets/icons/hero_classic.svg",
		"sprite": "",
	},
	"armored": {
		"id": "armored",
		"unlock_cost": 120,
		"max_hp_bonus": 35,
		"damage_resist": 0.20,
		"move_speed_mult": 0.92,
		"dash_cooldown_mult": 1.0,
		"toxic_dash": false,
		"accent": Color("#9b96a0"),
		"portrait": "res://assets/sprites/hero_armored_shroom.png",
		"sprite": "res://assets/sprites/hero_armored_shroom.png",
	},
	"swift": {
		"id": "swift",
		"unlock_cost": 180,
		"max_hp_bonus": -10,
		"damage_resist": 0.0,
		"move_speed_mult": 1.16,
		"dash_cooldown_mult": 0.78,
		"toxic_dash": true,
		"accent": Color("#6d54a3"),
		"portrait": "res://assets/sprites/hero_swift_spore.png",
		"sprite": "res://assets/sprites/hero_swift_spore.png",
	},
}

const HERO_IDS: Array[String] = ["classic", "armored", "swift"]
const STARTER_WEAPONS: Array[String] = ["spine_shooter", "bone_scythe", "ember_launcher"]

const WEAPONS: Dictionary = {
	"mushroom_spear": {
		"id": "mushroom_spear",
		"kind": "melee",
		"melee_style": "thrust",
		"base_damage": 13,
		"base_cooldown": 0.76,
		"range": 148.0,
		"knockback": 215.0,
		"base_cost": 28,
		"accent": Color("#d97a4a"),
		"hit_width": 25.0,
		"sprite": "res://assets/sprites/weapon_mushroom_spear.png",
		"draw_size": 64.0,
		"synergy_upgrade": "swift_legs",
		"evolution_id": "thunder_spear",
	},
	"bone_scythe": {
		"id": "bone_scythe",
		"kind": "melee",
		"melee_style": "sweep",
		"base_damage": 15,
		"base_cooldown": 0.94,
		"range": 126.0,
		"knockback": 265.0,
		"base_cost": 34,
		"accent": Color("#f0e6d2"),
		"hit_width": 28.0,
		"arc_span": deg_to_rad(165.0),
		"sprite": "res://assets/sprites/weapon_bone_scythe.png",
		"draw_size": 64.0,
		"synergy_upgrade": "melee_power",
		"evolution_id": "abyssal_chainsaw",
	},
	"fast_claw": {
		"id": "fast_claw",
		"kind": "melee",
		"melee_style": "slash",
		"base_damage": 9,
		"base_cooldown": 0.45,
		"range": 98.0,
		"knockback": 145.0,
		"base_cost": 28,
		"accent": Color("#d44b5e"),
		"hit_width": 26.0,
		"arc_span": deg_to_rad(140.0),
		"sprite": "res://assets/sprites/weapon_fast_claw.png",
		"draw_size": 50.0,
		"synergy_upgrade": "attack_speed",
		"evolution_id": "blood_cyclone_claws",
	},
	"ember_launcher": {
		"id": "ember_launcher",
		"kind": "ranged",
		"projectile_style": "ember",
		"base_damage": 16,
		"base_cooldown": 1.05,
		"range": 345.0,
		"knockback": 215.0,
		"base_cost": 38,
		"accent": Color("#e87028"),
		"projectile_speed": 540.0,
		"projectile_radius": 9.5,
		"projectile_lifetime": 0.72,
		"splash_radius": 58.0,
		"muzzle_local": Vector2(28.0, 1.5),
		"sprite": "res://assets/sprites/weapon_ember_launcher.png",
		"draw_size": 54.0,
		"synergy_upgrade": "all_damage",
		"evolution_id": "magma_cannon",
	},
	"spine_shooter": {
		"id": "spine_shooter",
		"kind": "ranged",
		"projectile_style": "spine",
		"base_damage": 11,
		"base_cooldown": 0.43,
		"range": 370.0,
		"knockback": 175.0,
		"base_cost": 26,
		"accent": Color("#e6d8b5"),
		"projectile_speed": 790.0,
		"projectile_radius": 6.0,
		"projectile_lifetime": 0.58,
		"splash_radius": 0.0,
		"muzzle_local": Vector2(28.5, 0.9),
		"sprite": "res://assets/sprites/weapon_spine_shooter.png",
		"draw_size": 54.0,
		"synergy_upgrade": "piercing_shots",
		"evolution_id": "ricochet_bow",
	},
	"venom_wand": {
		"id": "venom_wand",
		"kind": "ranged",
		"projectile_style": "venom",
		"base_damage": 11,
		"base_cooldown": 0.88,
		"range": 350.0,
		"knockback": 155.0,
		"base_cost": 34,
		"accent": Color("#6dc43b"),
		"projectile_speed": 560.0,
		"projectile_radius": 8.5,
		"projectile_lifetime": 0.72,
		"splash_radius": 74.0,
		"muzzle_local": Vector2(30.5, 0.2),
		"sprite": "res://assets/sprites/weapon_venom_wand.png",
		"draw_size": 60.0,
		"synergy_upgrade": "reach_boost",
		"evolution_id": "plague_scepter",
	},
}

const WEAPON_IDS: Array[String] = [
	"mushroom_spear",
	"bone_scythe",
	"fast_claw",
	"ember_launcher",
	"spine_shooter",
	"venom_wand",
]

const EVOLUTIONS: Dictionary = {
	"abyssal_chainsaw": {
		"id": "abyssal_chainsaw",
		"base_weapon": "bone_scythe",
		"synergy_upgrade": "melee_power",
		"damage_mult": 1.45,
		"cooldown_mult": 0.68,
		"range_mult": 1.25,
		"tint": Color("#ff9848"),
	},
	"ricochet_bow": {
		"id": "ricochet_bow",
		"base_weapon": "spine_shooter",
		"synergy_upgrade": "piercing_shots",
		"damage_mult": 1.38,
		"cooldown_mult": 0.76,
		"range_mult": 1.22,
		"bounces": 4,
		"tint": Color("#62e8ff"),
	},
	"magma_cannon": {
		"id": "magma_cannon",
		"base_weapon": "ember_launcher",
		"synergy_upgrade": "all_damage",
		"damage_mult": 1.50,
		"cooldown_mult": 0.82,
		"range_mult": 1.15,
		"splash_mult": 1.45,
		"tint": Color("#ff5924"),
	},
	"plague_scepter": {
		"id": "plague_scepter",
		"base_weapon": "venom_wand",
		"synergy_upgrade": "reach_boost",
		"damage_mult": 1.42,
		"cooldown_mult": 0.78,
		"range_mult": 1.20,
		"splash_mult": 1.40,
		"tint": Color("#9eff54"),
	},
	"blood_cyclone_claws": {
		"id": "blood_cyclone_claws",
		"base_weapon": "fast_claw",
		"synergy_upgrade": "attack_speed",
		"damage_mult": 1.35,
		"cooldown_mult": 0.65,
		"range_mult": 1.28,
		"lifesteal_chance": 0.25,
		"tint": Color("#ff3b5c"),
	},
	"thunder_spear": {
		"id": "thunder_spear",
		"base_weapon": "mushroom_spear",
		"synergy_upgrade": "swift_legs",
		"damage_mult": 1.44,
		"cooldown_mult": 0.75,
		"range_mult": 1.25,
		"chain_count": 3,
		"tint": Color("#5ad4ff"),
	},
}

const UPGRADES: Array[Dictionary] = [
	{"id": "attack_speed", "max_stacks": 6, "cost": 28, "accent": Color("#ffd447"), "sprite": "res://assets/sprites/upgrade_attack_speed.png", "has_neg": false},
	{"id": "max_hp", "max_stacks": 6, "cost": 26, "accent": Color("#e84848"), "sprite": "res://assets/sprites/upgrade_max_hp.png", "has_neg": false},
	{"id": "melee_power", "max_stacks": 5, "cost": 30, "accent": Color("#f08646"), "sprite": "res://assets/sprites/upgrade_melee_power.png", "has_neg": true},
	{"id": "ranged_power", "max_stacks": 5, "cost": 30, "accent": Color("#5cb8ff"), "sprite": "res://assets/sprites/upgrade_ranged_power.png", "has_neg": true},
	{"id": "swift_legs", "max_stacks": 5, "cost": 26, "accent": Color("#5ce063"), "sprite": "res://assets/sprites/upgrade_swift_legs.png", "has_neg": false},
	{"id": "shard_magnet", "max_stacks": 4, "cost": 24, "accent": Color("#76e883"), "sprite": "res://assets/sprites/upgrade_shard_magnet.png", "has_neg": false},
	{"id": "piercing_shots", "max_stacks": 4, "cost": 34, "accent": Color("#d4922a"), "sprite": "res://assets/sprites/upgrade_piercing_shots.png", "has_neg": false},
	{"id": "all_damage", "max_stacks": 6, "cost": 34, "accent": Color("#ff5e6c"), "sprite": "res://assets/sprites/upgrade_all_damage.png", "has_neg": true},
	{"id": "heal_potion", "max_stacks": 8, "cost": 22, "accent": Color("#4cc952"), "sprite": "res://assets/sprites/upgrade_heal_potion.png", "has_neg": false},
	{"id": "reach_boost", "max_stacks": 4, "cost": 28, "accent": Color("#75d6ff"), "sprite": "res://assets/sprites/upgrade_reach_boost.png", "has_neg": false},
]

const RELICS: Array[Dictionary] = [
	{"id": "spore_burst", "cost": 52, "icon": "res://assets/icons/relic_spore_burst.svg", "accent": Color("#6dc43b")},
	{"id": "fortress", "cost": 56, "icon": "res://assets/icons/relic_fortress.svg", "accent": Color("#8b8291")},
	{"id": "dash_mines", "cost": 54, "icon": "res://assets/icons/relic_dash_mines.svg", "accent": Color("#b53447")},
	{"id": "lightning_magnet", "cost": 58, "icon": "res://assets/icons/relic_lightning_magnet.svg", "accent": Color("#4dc4ff")},
]

const CURSED_DEALS: Array[Dictionary] = [
	{"id": "glass_fang", "cost": 32, "icon": "res://assets/icons/cursed_deal.svg"},
	{"id": "blood_pact", "cost": 30, "icon": "res://assets/icons/cursed_deal.svg"},
	{"id": "greedy_abyss", "cost": 26, "icon": "res://assets/icons/cursed_deal.svg"},
	{"id": "titan_shell", "cost": 34, "icon": "res://assets/icons/cursed_deal.svg"},
	{"id": "volatile_core", "cost": 36, "icon": "res://assets/icons/cursed_deal.svg"},
	{"id": "frenzy_spores", "cost": 28, "icon": "res://assets/icons/cursed_deal.svg"},
]

const META_UPGRADES: Array[Dictionary] = [
	{"id": "meta_max_hp", "max_level": 5, "costs": [30, 55, 90, 140, 210], "per_level": 12.0, "icon": "res://assets/icons/meta_max_hp.svg", "accent": Color("#b53447")},
	{"id": "meta_damage", "max_level": 5, "costs": [35, 65, 105, 160, 235], "per_level": 0.06, "icon": "res://assets/icons/meta_damage.svg", "accent": Color("#e87028")},
	{"id": "meta_move_speed", "max_level": 5, "costs": [30, 55, 90, 140, 200], "per_level": 0.04, "icon": "res://assets/icons/meta_move_speed.svg", "accent": Color("#5b8c47")},
	{"id": "meta_start_shards", "max_level": 5, "costs": [25, 50, 85, 130, 190], "per_level": 15.0, "icon": "res://assets/icons/meta_start_shards.svg", "accent": Color("#d4922a")},
	{"id": "meta_dash_cd", "max_level": 5, "costs": [35, 65, 100, 150, 215], "per_level": 0.06, "icon": "res://assets/icons/meta_dash_cd.svg", "accent": Color("#1c8ea6")},
	{"id": "meta_revive", "max_level": 1, "costs": [260], "per_level": 1.0, "icon": "res://assets/icons/meta_revive.svg", "accent": Color("#f2cf7e")},
]

# 10 Challenges (ZERO Boss references; tied to Wave 5, Wave 10, Elites, Perfect Dodge, Evolutions, Cursed Deals, Danger)
const CHALLENGES: Array[Dictionary] = [
	{"id": "ch_survive_w5", "target": 1, "reward_spores": 80, "unlock_relic": "spore_burst"},
	{"id": "ch_survive_w10", "target": 1, "reward_spores": 150, "unlock_relic": "fortress"},
	{"id": "ch_elites_10", "target": 10, "reward_spores": 75, "unlock_relic": ""},
	{"id": "ch_elites_35", "target": 35, "reward_spores": 140, "unlock_relic": "lightning_magnet"},
	{"id": "ch_dodge_15", "target": 15, "reward_spores": 90, "unlock_relic": "dash_mines"},
	{"id": "ch_evolve_1", "target": 1, "reward_spores": 110, "unlock_relic": ""},
	{"id": "ch_cursed_3", "target": 3, "reward_spores": 85, "unlock_relic": ""},
	{"id": "ch_danger_3", "target": 1, "reward_spores": 160, "unlock_relic": ""},
	{"id": "ch_kills_500", "target": 500, "reward_spores": 120, "unlock_relic": ""},
	{"id": "ch_no_hit_wave", "target": 1, "reward_spores": 100, "unlock_relic": ""},
]

const ENEMIES: Dictionary = {
	"swarmer": {
		"id": "swarmer",
		"max_hp": 42,
		"speed": 158.0,
		"radius": 15.0,
		"contact_damage": 12,
		"xp": 7,
		"shards": 1,
		"kb_resist": 0.0,
		"is_flying": false,
		"body_color": Color("#e87a30"),
		"ichor_color": Color("#5c2d12"),
		"sprite": "res://assets/sprites/enemy_swarmer.png",
		"draw_size": 52.0,
	},
	"charger": {
		"id": "charger",
		"max_hp": 105,
		"speed": 96.0,
		"radius": 24.0,
		"contact_damage": 24,
		"xp": 26,
		"shards": 5,
		"kb_resist": 0.72,
		"is_flying": false,
		"body_color": Color("#cc354a"),
		"ichor_color": Color("#591620"),
		"sprite": "res://assets/sprites/enemy_charger.png",
		"draw_size": 84.0,
		"charge_range": 345.0,
		"charge_windup": 0.72,
		"charge_duration": 0.54,
		"charge_speed": 545.0,
		"charge_recover": 0.68,
		"charge_cooldown": 3.15,
	},
	"spitter": {
		"id": "spitter",
		"max_hp": 62,
		"speed": 114.0,
		"radius": 18.0,
		"contact_damage": 15,
		"xp": 15,
		"shards": 3,
		"kb_resist": 0.18,
		"is_flying": false,
		"body_color": Color("#78d645"),
		"ichor_color": Color("#2d5c18"),
		"sprite": "res://assets/sprites/enemy_spitter.png",
		"draw_size": 64.0,
		"preferred_range": 280.0,
		"retreat_range": 148.0,
		"spit_windup": 0.58,
		"spit_cooldown": 2.35,
		"spit_speed": 315.0,
		"spit_damage": 15,
	},
	"burrower": {
		"id": "burrower",
		"max_hp": 58,
		"speed": 124.0,
		"radius": 17.0,
		"contact_damage": 16,
		"xp": 16,
		"shards": 3,
		"kb_resist": 0.30,
		"is_flying": false,
		"body_color": Color("#996b34"),
		"ichor_color": Color("#452b14"),
		"sprite": "res://assets/sprites/enemy_burrower.png",
		"draw_size": 58.0,
		"surface_duration": 3.6,
		"dive_duration": 0.32,
		"burrow_speed_mult": 2.08,
		"burrow_max_duration": 2.45,
		"warn_duration": 0.50,
		"emerge_damage": 18,
		"pebble_speed": 285.0,
		"pebble_damage": 11,
	},
	"flyer": {
		"id": "flyer",
		"max_hp": 48,
		"speed": 176.0,
		"radius": 16.0,
		"contact_damage": 13,
		"xp": 15,
		"shards": 3,
		"kb_resist": 0.10,
		"is_flying": true,
		"body_color": Color("#f06c1d"),
		"ichor_color": Color("#4d1b0a"),
		"sprite": "res://assets/sprites/enemy_flyer.png",
		"draw_size": 60.0,
		"preferred_range": 235.0,
		"retreat_range": 135.0,
		"ember_windup": 0.35,
		"ember_cooldown": 2.1,
		"ember_speed": 390.0,
		"ember_damage": 14,
	},
	"drone": {
		"id": "drone",
		"max_hp": 38,
		"speed": 192.0,
		"radius": 17.0,
		"contact_damage": 15,
		"xp": 14,
		"shards": 2,
		"kb_resist": 0.14,
		"is_flying": true,
		"body_color": Color("#e63737"),
		"ichor_color": Color("#591119"),
		"sprite": "res://assets/sprites/enemy_drone.png",
		"draw_size": 58.0,
		"trigger_range": 68.0,
		"prime_duration": 0.55,
		"blast_radius": 112.0,
		"blast_player_damage": 32,
		"blast_enemy_damage": 54,
	},
}

var _offer_seq: int = 1


func get_wave_shop_price_scale(wave_cleared: int) -> float:
	return 1.0 + float(maxi(0, wave_cleared - 1)) * 0.22


func get_weapon_tier_damage(weapon_id: String, tier: int, evolved: bool = false) -> int:
	var def: Dictionary = WEAPONS[weapon_id]
	var idx: int = clampi(tier - 1, 0, 3)
	var dmg: float = float(def["base_damage"]) * TIER_DAMAGE_MULT[idx]
	if evolved:
		var evo_id: String = str(def.get("evolution_id", ""))
		if EVOLUTIONS.has(evo_id):
			dmg *= float(EVOLUTIONS[evo_id]["damage_mult"])
	return roundi(dmg)


func get_weapon_tier_cooldown(weapon_id: String, tier: int, evolved: bool = false) -> float:
	var def: Dictionary = WEAPONS[weapon_id]
	var idx: int = clampi(tier - 1, 0, 3)
	var cd: float = float(def["base_cooldown"]) * TIER_COOLDOWN_MULT[idx]
	if evolved:
		var evo_id: String = str(def.get("evolution_id", ""))
		if EVOLUTIONS.has(evo_id):
			cd *= float(EVOLUTIONS[evo_id]["cooldown_mult"])
	return snappedf(cd, 0.01)


func get_weapon_tier_cost(weapon_id: String, tier: int, wave_cleared: int = 1) -> int:
	var def: Dictionary = WEAPONS[weapon_id]
	var idx: int = clampi(tier - 1, 0, 3)
	return roundi(float(def["base_cost"]) * TIER_COST_MULT[idx] * get_wave_shop_price_scale(wave_cleared))


func get_upgrade_def(upgrade_id: String) -> Dictionary:
	for u in UPGRADES:
		if str(u["id"]) == upgrade_id:
			return u
	return {}


func get_relic_def(relic_id: String) -> Dictionary:
	for r in RELICS:
		if str(r["id"]) == relic_id:
			return r
	return {}


func get_cursed_def(cursed_id: String) -> Dictionary:
	for c in CURSED_DEALS:
		if str(c["id"]) == cursed_id:
			return c
	return {}


func get_meta_def(meta_id: String) -> Dictionary:
	for m in META_UPGRADES:
		if str(m["id"]) == meta_id:
			return m
	return {}


func get_meta_next_cost(meta_id: String, current_level: int) -> int:
	var def: Dictionary = get_meta_def(meta_id)
	if def.is_empty():
		return -1
	var max_lvl: int = int(def["max_level"])
	if current_level >= max_lvl:
		return -1
	var costs: Array = def["costs"]
	return int(costs[current_level])


func calculate_run_golden_spores(wave_reached: int, kills: int, elites: int, chest_spores: int, danger_level: int, cursed_mult: float = 1.0) -> int:
	var wave_reward: int = maxi(1, wave_reached) * 9 + maxi(0, wave_reached - 1) * 4
	var kill_reward: int = int(kills / 5)
	var elite_reward: int = elites * 6
	var base_total: int = maxi(8, wave_reward + kill_reward + elite_reward + chest_spores)
	var danger_cfg: Dictionary = GameConfig.get_danger_config(danger_level)
	return roundi(float(base_total) * float(danger_cfg["spore_mult"]) * cursed_mult)


func get_wave_definition(wave_number: int) -> Dictionary:
	var is_challenge: bool = wave_number >= 5 and (wave_number % 5 == 0)
	if wave_number == 1:
		return {
			"wave": 1, "duration": 28.0, "hp_mult": 1.0, "speed_mult": 1.0, "is_challenge": false,
			"caps": {"total": 11, "charger": 0, "spitter": 0, "burrower": 0, "flyer": 0, "drone": 0},
			"meteors": false, "beam": false,
			"beats": [
				{"pattern": "skitter_arc", "units": [{"id": "swarmer", "count": 4}], "breather": 2.2},
				{"pattern": "flank_pincer", "units": [{"id": "swarmer", "count": 5}], "breather": 2.2},
				{"pattern": "encircle_ring", "units": [{"id": "swarmer", "count": 6}], "breather": 2.3},
			],
		}
	if wave_number == 2:
		return {
			"wave": 2, "duration": 30.0, "hp_mult": 1.18, "speed_mult": 1.04, "is_challenge": false,
			"caps": {"total": 15, "charger": 2, "spitter": 0, "burrower": 2, "flyer": 2, "drone": 0},
			"meteors": false, "beam": false,
			"beats": [
				{"pattern": "skitter_arc", "units": [{"id": "swarmer", "count": 5}, {"id": "burrower", "count": 1}], "breather": 2.2},
				{"pattern": "goliath_vanguard", "units": [{"id": "charger", "count": 1}, {"id": "flyer", "count": 1}, {"id": "swarmer", "count": 4}], "breather": 2.5},
				{"pattern": "flank_pincer", "units": [{"id": "burrower", "count": 2}, {"id": "swarmer", "count": 5}], "breather": 2.3},
			],
		}
	if wave_number == 3:
		return {
			"wave": 3, "duration": 32.0, "hp_mult": 1.36, "speed_mult": 1.08, "is_challenge": false,
			"caps": {"total": 18, "charger": 2, "spitter": 2, "burrower": 3, "flyer": 3, "drone": 3},
			"meteors": true, "beam": false,
			"beats": [
				{"pattern": "spitter_perimeter", "units": [{"id": "spitter", "count": 2}, {"id": "flyer", "count": 2}, {"id": "swarmer", "count": 4}], "breather": 2.3},
				{"pattern": "flank_pincer", "units": [{"id": "drone", "count": 2}, {"id": "burrower", "count": 2}, {"id": "swarmer", "count": 4}], "breather": 2.3},
				{"pattern": "goliath_vanguard", "units": [{"id": "charger", "count": 1}, {"id": "drone", "count": 2}, {"id": "swarmer", "count": 5}], "breather": 2.5},
			],
		}
	if wave_number == 4:
		return {
			"wave": 4, "duration": 34.0, "hp_mult": 1.56, "speed_mult": 1.12, "is_challenge": false,
			"caps": {"total": 20, "charger": 3, "spitter": 3, "burrower": 3, "flyer": 4, "drone": 4},
			"meteors": false, "beam": true,
			"beats": [
				{"pattern": "escort_screen", "units": [{"id": "flyer", "count": 2}, {"id": "burrower", "count": 2}, {"id": "swarmer", "count": 5}], "breather": 2.2},
				{"pattern": "goliath_vanguard", "units": [{"id": "charger", "count": 2}, {"id": "drone", "count": 3}, {"id": "swarmer", "count": 4}], "breather": 2.4},
				{"pattern": "encircle_ring", "units": [{"id": "spitter", "count": 2}, {"id": "flyer", "count": 2}, {"id": "swarmer", "count": 5}], "breather": 2.3},
			],
		}
	if wave_number == 5:
		return {
			"wave": 5, "duration": 38.0, "hp_mult": 1.68, "speed_mult": 1.13, "is_challenge": true,
			"caps": {"total": 22, "charger": 3, "spitter": 3, "burrower": 3, "flyer": 4, "drone": 4},
			"meteors": true, "beam": false,
			"beats": [
				{"pattern": "goliath_vanguard", "units": [{"id": "charger", "count": 2}, {"id": "spitter", "count": 2}, {"id": "swarmer", "count": 5}], "breather": 2.2},
				{"pattern": "flank_pincer", "units": [{"id": "flyer", "count": 2}, {"id": "drone", "count": 3}, {"id": "burrower", "count": 2}, {"id": "swarmer", "count": 5}], "breather": 2.3},
				{"pattern": "encircle_ring", "units": [{"id": "charger", "count": 1}, {"id": "spitter", "count": 2}, {"id": "flyer", "count": 2}, {"id": "swarmer", "count": 6}], "breather": 2.4},
			],
		}

	var extra: int = maxi(0, wave_number - 5)
	var breather_base: float = maxf(1.75, (2.05 if is_challenge else 2.2) - float(extra) * 0.07)
	return {
		"wave": wave_number,
		"duration": 40.0 if is_challenge else 36.0,
		"hp_mult": 1.78 * pow(1.2, float(extra)),
		"speed_mult": minf(1.40, 1.16 + float(extra) * 0.028),
		"is_challenge": is_challenge,
		"caps": {
			"total": mini(32, (26 if is_challenge else 24) + extra * 2),
			"charger": mini(6, (4 if is_challenge else 3) + int((extra + 1) / 2)),
			"spitter": mini(5, 4 + int(extra / 2)),
			"burrower": mini(5, 4 + int(extra / 2)),
			"flyer": mini(6, 4 + int((extra + 1) / 2)),
			"drone": mini(7, 5 + int((extra + 1) / 2)),
		},
		"meteors": (wave_number % 2 == 1) or wave_number >= 7,
		"beam": (wave_number % 2 == 0) or wave_number >= 6,
		"beats": [
			{
				"pattern": "escort_screen",
				"units": [
					{"id": "flyer", "count": mini(4, 2 + int((extra + 1) / 2))},
					{"id": "spitter", "count": mini(3, 2 + int(extra / 3))},
					{"id": "burrower", "count": mini(3, 2 + int(extra / 2))},
					{"id": "swarmer", "count": mini(8, 5 + int(extra / 2))},
				],
				"breather": breather_base,
			},
			{
				"pattern": "goliath_vanguard",
				"units": [
					{"id": "charger", "count": mini(4, 2 + int((extra + 1) / 2))},
					{"id": "drone", "count": mini(5, 3 + int((extra + 1) / 2))},
					{"id": "swarmer", "count": mini(8, 5 + int(extra / 2))},
				],
				"breather": breather_base + 0.25,
			},
			{
				"pattern": "encircle_ring",
				"units": [
					{"id": "drone", "count": mini(4, 2 + int(extra / 2))},
					{"id": "burrower", "count": mini(3, 2 + int(extra / 3))},
					{"id": "flyer", "count": mini(3, 2 + int(extra / 3))},
					{"id": "swarmer", "count": mini(9, 6 + int(extra / 2))},
				],
				"breather": breather_base + 0.2,
			},
		],
	}


func roll_shop_offers(owned_weapons: Array, owned_upgrades: Dictionary, owned_relics: Array, owned_cursed: Array, wave_cleared: int, hp_ratio: float) -> Array[Dictionary]:
	var offers: Array[Dictionary] = []
	var price_scale: float = get_wave_shop_price_scale(wave_cleared)
	var slots_full: bool = owned_weapons.size() >= GameConfig.PLAYER_MAX_WEAPONS

	var mergeables: Array[Dictionary] = []
	for w in owned_weapons:
		if int(w["tier"]) < 4:
			mergeables.append(w)

	var picked_weapons: Array[String] = []
	if not slots_full:
		var melee_pool: Array[String] = ["mushroom_spear", "bone_scythe", "fast_claw"]
		var ranged_pool: Array[String] = ["ember_launcher", "spine_shooter", "venom_wand"]
		melee_pool.shuffle()
		ranged_pool.shuffle()
		var t1: int = 2 if (wave_cleared >= 4 and randf() < 0.30) else 1
		var t2: int = 2 if (wave_cleared >= 3 and randf() < 0.35) else 1
		offers.append({
			"offer_id": "offer_%d" % _offer_seq, "kind": "weapon", "item_id": melee_pool[0],
			"tier": t1, "cost": get_weapon_tier_cost(melee_pool[0], t1, wave_cleared), "purchased": false,
		})
		_offer_seq += 1
		offers.append({
			"offer_id": "offer_%d" % _offer_seq, "kind": "weapon", "item_id": ranged_pool[0],
			"tier": t2, "cost": get_weapon_tier_cost(ranged_pool[0], t2, wave_cleared), "purchased": false,
		})
		_offer_seq += 1
	else:
		for slot_idx in range(2):
			var chosen_id: String = WEAPON_IDS[0]
			var tier: int = 1
			var unused_merge: Array[Dictionary] = []
			for m in mergeables:
				if not picked_weapons.has(str(m["weapon_id"])):
					unused_merge.append(m)
			if not unused_merge.is_empty():
				var cand: Dictionary = unused_merge[randi() % unused_merge.size()]
				chosen_id = str(cand["weapon_id"])
				tier = int(cand["tier"])
			else:
				var pool: Array[String] = WEAPON_IDS.duplicate()
				pool.shuffle()
				for p_id in pool:
					if not picked_weapons.has(p_id):
						chosen_id = p_id
						break
				if wave_cleared >= 6 and randf() < 0.25:
					tier = 3
				elif wave_cleared >= 3 and randf() < 0.35:
					tier = 2
			picked_weapons.append(chosen_id)
			offers.append({
				"offer_id": "offer_%d" % _offer_seq, "kind": "weapon", "item_id": chosen_id,
				"tier": tier, "cost": get_weapon_tier_cost(chosen_id, tier, wave_cleared), "purchased": false,
			})
			_offer_seq += 1

	# Offer 3: Standard Stat Upgrade (or synergy upgrade hint!)
	var avail_upgrades: Array[Dictionary] = []
	for u in UPGRADES:
		if int(owned_upgrades.get(str(u["id"]), 0)) < int(u["max_stacks"]):
			avail_upgrades.append(u)
	avail_upgrades.shuffle()
	var chosen_up: Dictionary = {}
	if hp_ratio < 0.60:
		for u in avail_upgrades:
			if str(u["id"]) == "heal_potion":
				chosen_up = u
				break
	if chosen_up.is_empty() and not avail_upgrades.is_empty():
		chosen_up = avail_upgrades[0]
	if not chosen_up.is_empty():
		offers.append({
			"offer_id": "offer_%d" % _offer_seq, "kind": "upgrade", "item_id": str(chosen_up["id"]),
			"tier": 1, "cost": roundi(float(chosen_up["cost"]) * price_scale), "purchased": false,
		})
		_offer_seq += 1

	# Offer 4: Rule-Breaker Relic OR Cursed Deal (flat deep burgundy card!) OR second upgrade
	var avail_relics: Array[Dictionary] = []
	for r in RELICS:
		if not owned_relics.has(str(r["id"])):
			avail_relics.append(r)
	var avail_cursed: Array[Dictionary] = []
	for c in CURSED_DEALS:
		if not owned_cursed.has(str(c["id"])):
			avail_cursed.append(c)

	var roll_special: float = randf()
	if wave_cleared >= 2 and not avail_cursed.is_empty() and roll_special < 0.50:
		avail_cursed.shuffle()
		var c: Dictionary = avail_cursed[0]
		offers.append({
			"offer_id": "offer_%d" % _offer_seq, "kind": "cursed", "item_id": str(c["id"]),
			"tier": 1, "cost": roundi(float(c["cost"]) * price_scale), "purchased": false,
		})
		_offer_seq += 1
	elif not avail_relics.is_empty() and roll_special < 0.85:
		avail_relics.shuffle()
		var r: Dictionary = avail_relics[0]
		offers.append({
			"offer_id": "offer_%d" % _offer_seq, "kind": "relic", "item_id": str(r["id"]),
			"tier": 1, "cost": roundi(float(r["cost"]) * price_scale), "purchased": false,
		})
		_offer_seq += 1
	elif avail_upgrades.size() > 1:
		var second_up: Dictionary = avail_upgrades[1]
		if str(second_up["id"]) == str(chosen_up.get("id", "")) and avail_upgrades.size() > 2:
			second_up = avail_upgrades[2]
		offers.append({
			"offer_id": "offer_%d" % _offer_seq, "kind": "upgrade", "item_id": str(second_up["id"]),
			"tier": 1, "cost": roundi(float(second_up["cost"]) * price_scale), "purchased": false,
		})
		_offer_seq += 1

	return offers
