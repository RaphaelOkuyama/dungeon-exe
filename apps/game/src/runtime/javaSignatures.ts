import type { JavaHostSignature } from '@dungeon/scripting';

const declarations = new Map<string, JavaHostSignature[]>();

/** Registra a assinatura completa e cada prefixo que o motor aceita como argumento opcional. */
function declare(names: string, result: string, params: readonly string[] = [], minimum = params.length) {
  for (const name of names.trim().split(/\s+/)) {
    const overloads = declarations.get(name) ?? [];
    for (let arity = minimum; arity <= params.length; arity++) {
      overloads.push(Object.freeze({ result, params: Object.freeze(params.slice(0, arity)) }));
    }
    declarations.set(name, overloads);
  }
}

// Administração, comunicação e coordenação da guilda.
declare('has_tech can_learn_tech learn_tech recruit_adventurer', 'boolean', ['String']);
declare('get_registered_scripts', 'String[]');
declare('run_registered', 'boolean', ['int', 'String']);
declare('spawn_agent', 'long', ['String']);
declare('wait_for has_finished', 'boolean', ['int']);
declare('agent_count max_agents', 'long');
declare('start_serpent stop_serpent', 'boolean');
declare('get_serpent_apple', 'int[]');
declare('get_serpent_length', 'long');
declare('get_script_state', 'String', ['int']);
declare('stop_adventurer join_ally_encounter heal_ally', 'boolean', ['int']);
declare('get_available_resource get_reserved_resource', 'long', ['Resource']);
declare('reserve_resource', 'Long', ['Resource', 'long', 'int'], 2);
declare('release_reservation complete_task fail_task', 'boolean', ['long']);
declare('get_reservation_state', 'String', ['long']);
declare('send_message', 'boolean', ['int', 'Object']);
declare('receive_message', 'Object[]'); // [id, carga útil]
declare('has_message', 'boolean');
declare('broadcast_message', 'boolean', ['Object']);
declare('wait_message', 'Object[]', ['int']);
declare('shared_get', 'Object', ['String']);
declare('shared_set', 'boolean', ['String', 'Object']);
declare('atomic_add', 'Long', ['String', 'long']);
declare('compare_and_set', 'boolean', ['String', 'Object', 'Object']);
declare('acquire_lock', 'boolean', ['String', 'int']);
declare('release_lock release_semaphore', 'boolean', ['String']);
declare('acquire_semaphore', 'boolean', ['String', 'int', 'int'], 2);
declare('enqueue_task', 'Long', ['String', 'Object']);
declare('claim_task', 'Object[]', ['String']); // [id, carga útil, tentativa]
declare('reserve_tile', 'boolean', ['int', 'int', 'int']);
declare('release_tile', 'boolean', ['int', 'int']);
declare('get_allies', 'int[]');
declare('get_ally_health', 'Integer', ['int']);
declare('get_ally_position', 'int[]', ['int']);

// Base, indústria e mercado.
declare('get_base_width get_base_height get_energy_supply get_energy_demand', 'int');
declare('get_facilities', 'int[]');
declare('can_build', 'boolean', ['Building', 'int', 'int', 'boolean'], 3);
declare('build', 'Integer', ['Building', 'int', 'int', 'boolean'], 3);
declare('get_facility_type', 'Building', ['int']);
declare('get_facility_level get_queue_capacity get_job_progress', 'Integer', ['int']);
declare('get_facility_state get_job_state', 'String', ['int']);
declare(
  'can_upgrade_facility upgrade_facility dismantle_facility cancel_job collect_production pause_facility resume_facility recover_at',
  'boolean',
  ['int'],
);
declare('move_facility', 'boolean', ['int', 'int', 'int', 'boolean'], 3);
declare('expand_base', 'boolean');
declare('get_build_cost', 'Object[][]', ['Building']); // [chave de custo, quantidade]
declare('get_production_queue', 'int[]', ['int']);
for (const recipe of ['IndustrialRecipe', 'Recipe']) {
  declare('can_enqueue_production', 'boolean', ['int', recipe, 'int']);
  declare('enqueue_production', 'Integer', ['int', recipe, 'int', 'int'], 3);
  declare('get_industrial_cost', 'Object[][]', [recipe]);
}
declare(
  'set_job_priority set_facility_priority set_facility_energy_limit workshop_upgrade workshop_recycle',
  'boolean',
  ['int', 'int'],
);
declare('get_material_stock get_material_capacity', 'long', ['Material']);
declare('set_material_limit', 'boolean', ['Material', 'long']);
declare('get_production_rate get_consumption_rate', 'long[]', ['Resource']); // [quantidade, ticks]
declare('set_industrial_reserve', 'boolean', ['long']);
declare('research_at', 'boolean', ['int', 'Technology']);
declare('train_at', 'boolean', ['int', 'Enemy']);
for (const destination of ['Dungeon', 'Encounter']) {
  declare('prepare_expedition', 'Integer', ['int', destination, 'int']);
  declare('travel_from_base', 'boolean', ['int', destination]);
}
declare('workshop_enchant', 'boolean', ['int', 'int', 'Enchant']);
declare('get_market_stock', 'Long', ['Resource']);
declare('get_buy_price get_sell_price', 'Long', ['Resource', 'int'], 1);
declare('market_buy', 'Long', ['Resource', 'int', 'long', 'String'], 3);
declare('market_sell', 'Long', ['Resource', 'int', 'long']);
declare('set_budget', 'boolean', ['String', 'long']);
declare('get_budget', 'long[]', ['String']); // [limite, gasto]
declare('reserve_budget', 'Long', ['String', 'long', 'int']);

// Minijogos e artefatos. Os tabuleiros e as coordenadas têm cópias tipadas.
declare('get_challenges', 'Object[][]'); // [Challenge, boolean]
declare('enter_challenge', 'boolean', ['Challenge', 'Difficulty', 'int'], 1);
declare('get_challenge_record', 'Integer', ['Challenge', 'Difficulty', 'int'], 1);
declare('leave_challenge restart_challenge unequip_artifact', 'boolean');
declare('get_challenge_state', 'ChallengeState');
declare('get_challenge_score', 'Integer');
declare('get_challenge_type', 'Challenge');
declare('get_challenge_deadline', 'Long');
declare('get_board_size get_snake_head get_orb_position get_keeper_position get_piece_position', 'int[]');
declare(
  'get_scales get_fragments get_snake_length get_piece_rotation get_lines_cleared drop_piece get_rune_count',
  'int',
);
declare('get_artifacts', 'Artifact[]');
declare('craft_artifact equip_artifact', 'boolean', ['Artifact']);
declare('get_active_artifact', 'Artifact');
declare('get_direction_transform', 'Direction', ['Direction']);
declare('get_snake_direction', 'Direction');
declare(
  'get_snake_body get_blocks get_goals get_board get_piece_cells get_obstacles get_splitters get_path',
  'int[][]',
);
declare('get_board_cell', 'BoardCell', ['int', 'int']);
declare('get_current_piece get_next_piece', 'Piece');
declare('get_piece_shape', 'int[][]', ['Piece', 'int'], 1);
declare('rotate_piece is_deducible start_siege is_siege_started simulate_circuit is_in_check', 'boolean');
declare('move_piece', 'boolean', ['Direction']);
declare('get_cell_state', 'CellState', ['int', 'int']);
declare('get_adjacent_count', 'Integer', ['int', 'int']);
declare('reveal_tile get_puzzle_cell', 'int', ['int', 'int']);
declare('flag_tile unflag_tile is_fixed_cell clear_puzzle_cell get_cell', 'boolean', ['int', 'int']);
declare('get_mirrors get_receivers get_invaders get_towers get_inputs get_outputs', 'int[]');
declare('get_mirror_position get_receiver_position get_invader_position', 'int[]', ['int']);
declare('get_mirror_orientation get_receiver_color get_invader_kind', 'String', ['int']);
declare('get_resonance_links', 'int[]', ['int']);
declare('get_emitters get_filters', 'Object[][]'); // [x, y, cor] ou [x, y, direção, cor]
declare('get_receiver_state rotate_mirror upgrade_tower', 'boolean', ['int']);
declare(
  'get_wave get_wave_count get_fortress_health get_siege_gold get_component_limit get_puzzle_size',
  'int',
);
declare('get_invader_health get_invader_distance', 'Integer', ['int']);
declare('get_tower_info', 'Object[]', ['int']); // [Tower, x, y, nível]
declare('get_tower_cost', 'int', ['Tower']);
declare('build_tower', 'Integer', ['Tower', 'int', 'int']);
declare('set_tower_target', 'boolean', ['int', 'Integer']);
declare('get_allowed_components', 'Component[]');
declare('place_component', 'int', ['Component', 'int', 'int'], 1);
declare('connect_components', 'boolean', ['int', 'int', 'int'], 2);
declare('set_input', 'boolean', ['int', 'boolean']);
declare('get_output', 'Boolean', ['int']);
declare('submit_circuit', 'Object[]'); // [resolvido, erros]
declare('set_puzzle_cell', 'boolean', ['int', 'int', 'int']);
declare('get_chess_board', 'String[]');
declare('get_piece', 'String', ['int', 'int']);
declare('get_legal_moves', 'int[][][]');
declare('get_chess_turn get_chess_result get_life_goal', 'String');
declare(
  'get_moves_left get_generation get_population get_edit_budget get_fractal_order advance_generation',
  'int',
);
declare('get_last_opponent_move get_automaton_rule', 'int[][]');
declare('play_chess_move', 'boolean', ['int[]', 'int[]', 'String'], 2);
declare('set_cell', 'boolean', ['int', 'int', 'boolean']);

// Endgame, eventos e identidade.
declare('enter_abyss enter_boss_rush enter_arcane_arena', 'boolean', ['String'], 0);
declare('get_abyss_depth get_endgame_stage get_endgame_supplies_left', 'Integer');
declare('get_abyss_modifiers', 'String[]');
declare('get_abyss_objective get_extraction_state get_self_name get_dungeon_id', 'String');
declare('can_descend descend extract continue_endgame', 'boolean');
declare('get_active_events get_adventurers', 'int[]');
declare('get_event_type get_adventurer_state', 'String', ['int']);
declare('get_event_duration', 'Long', ['int']);
declare('get_event_modifiers', 'String[]', ['int']);
declare('forecast_event', 'Object[]'); // [nome do evento, tick]
declare('get_self_id', 'int');

// Arena, RPG e combate.
declare('attack', 'void', ['int'], 0);
declare('collect', 'void');
declare('move', 'void', ['Direction']);
declare('can_move dodge swap', 'boolean', ['Direction']);
declare('get_position', 'int[]');
declare('get_pos_x get_pos_y get_width get_height get_health get_max_health get_mana get_max_mana', 'int');
declare(
  'enemy_nearby can_attack can_collect is_alive leave_training is_training rest leave_encounter',
  'boolean',
);
// Inimigos de encontro usam identificadores que não são constantes da enumeração de invocação.
declare('get_enemy_type', 'String', ['int'], 0);
declare('get_enemy_health get_enemy_max_health get_enemy_attack', 'Integer', ['int'], 0);
declare('get_stat', 'double', ['Stat']);
declare('equip upgrade_item recycle_item', 'boolean', ['int']);
declare('unequip', 'boolean', ['Slot']);
declare('get_equipped', 'Integer', ['Slot']);
declare('get_equipment', 'Map<Slot,Integer>');
declare('get_items', 'int[]', ['Slot'], 0);
declare('get_item_type', 'Gear', ['int']);
declare('get_item_stat', 'Double', ['int', 'Stat']);
declare('enter_training summon can_summon', 'boolean', ['Enemy']);
declare('craft can_craft', 'boolean', ['Recipe', 'int'], 1);
declare('get_recipe_cost', 'long', ['Recipe', 'Resource']);
declare('get_item_count', 'int', ['Item']);
declare('can_use_item use_item', 'boolean', ['Item']);
declare('get_item_level', 'Integer', ['int']);
declare('enchant', 'boolean', ['int', 'Enchant']);
declare('cast can_cast', 'boolean', ['Skill', 'int'], 1);
declare('get_cooldown', 'int', ['Skill']);
declare('has_effect', 'boolean', ['Effect']);
declare('get_effect_duration', 'int', ['Effect']);
declare('get_enemy_resistance', 'Double', ['DamageType', 'int'], 1);
declare('enter_encounter', 'boolean', ['Encounter']);
declare('get_encounter_state', 'EncounterState');
declare('get_enemies get_incoming_attacks get_boss_parts', 'int[]');
declare('get_enemy_position', 'int[]', ['int']);
declare('get_enemy_distance', 'Integer', ['int']);
declare('get_enemy_behavior', 'Behavior', ['int']);
declare('get_attack_cells', 'int[][]', ['int']);
declare('get_attack_impact_tick', 'Long', ['int']);
declare('get_recent_actions', 'String[]');
declare('get_damage_taken get_level get_fusion_size get_corruption', 'int');
declare('get_boss_phase get_boss_health', 'Integer');
declare('get_gold get_experience get_tick', 'long');
declare('get_resource', 'long', ['Resource']);
declare('wait', 'void', ['int']);

// Criaturas, economia e masmorras.
declare(
  'prepare_circle clear_tile is_fused is_energy_active use_holy_water use_catalyst is_corrupted',
  'boolean',
);
declare('get_tile_type', 'Tile', ['Direction'], 0);
declare('get_enemy_state', 'EnemyState');
declare('measure', 'Integer', ['Direction'], 0);
declare('get_synergy', 'Object[]'); // [criatura, posição]
declare('get_cost', 'Map<Resource,Long>', ['Enemy']);
declare('set_energy_mode', 'void', ['EnergyMode']);
declare('set_energy_reserve', 'void', ['long']);
declare('get_capacity', 'Long', ['Resource']);
declare('get_blessing', 'double');
declare('is_unlocked can_unlock unlock', 'boolean', ['Technology']);
declare('get_unlock_cost', 'long', ['Technology']);
declare('craft_catalyst create_maze', 'boolean', ['int']);
declare('enter_dungeon', 'boolean', ['Dungeon']);
declare('leave_dungeon reuse_maze', 'boolean');
declare('get_world_type', 'WorldType');
declare('get_visible_tiles', 'int[][]');
declare('is_visible is_discovered', 'boolean', ['int', 'int']);
declare('get_move_cost', 'Integer', ['Direction']);
declare('get_exit_position', 'int[]');
declare('get_exploration_progress', 'int');
declare('get_objects get_keys get_traps', 'int[]');
declare('get_object_type', 'DungeonObject', ['int']);
declare('get_object_position', 'int[]', ['int']);
declare('get_object_info', 'Map<String,Object>', ['int']);
declare('interact', 'boolean', ['int']);
declare('get_trap_state', 'TrapState', ['int']);
declare('get_trap_next_activation', 'Long', ['int']);
declare('get_trap_cells', 'int[][]', ['int']);

// Funções exclusivas do Laboratório. Valores de asserção e rastreamento passam pela fronteira estrutural.
declare('assert_equal assert_not_equal', 'void', ['Object', 'Object']);
declare('assert_true assert_false', 'void', ['boolean']);
declare('lab_param', 'Integer', ['String']);
declare('trace_value', 'void', ['String', 'Object']);

export const JAVA_HOST_SIGNATURES: Readonly<Record<string, readonly JavaHostSignature[]>> = Object.freeze(
  Object.fromEntries([...declarations].map(([name, overloads]) => [name, Object.freeze(overloads)])),
);
