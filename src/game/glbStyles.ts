// Which CC0 GLB people fit each outfit style, and the names of their files (see public/models/CREDITS.md).
// People come from "Low Poly Characters: Rigged & Animated 3D People" (CC0). The extra files are fetched at build time.
export const CHARACTER_MODELS = [
  'crowd_spectator_man_blue_tshirt', 'crowd_spectator_woman_green_polo', 'crowd_spectator_man_gray_jacket',
  'crowd_spectator_man_red_tshirt_shorts', 'crowd_spectator_woman_purple_jacket', 'crowd_spectator_man_white_polo',
  'crowd_spectator_woman_pink_tshirt', 'crowd_spectator_man_green_jacket_jeans', 'crowd_spectator_man_white_tshirt_beard',
  'crowd_spectator_man_red_shirt_cap', 'crowd_spectator_man_green_jacket_bald', 'crowd_spectator_man_navy_suit_tie',
  'crowd_spectator_old_woman_navy_blazer', 'crowd_spectator_old_man_straw_hat', 'crowd_spectator_old_man_green_tshirt_cap',
  'crowd_spectator_old_man_blue_polo', 'crowd_spectator_old_woman_headscarf', 'crowd_marshal_man_orange_vest',
  'crowd_marshal_man_red_vest', 'crowd_mechanic_man_navy_overalls', 'crowd_worker_man_light_blue_shirt',
  'crowd_mechanic_woman_orange_overalls', 'rally_driver_man_01', 'rally_driver_man_06', 'rally_driver_man_05', 'farmer_bento',
  // 16 more people from the same CC0 pack (fetched at build): blazers, overalls, chefs, drivers.
  'rally_driver_woman_01', 'co_driver_caetano', 'team_director_marta', 'rival_team_owner_augusto', 'privateer_team_founder_tiao',
  'team_boss_rosa', 'radio_host_lu', 'driver_academy_head_rafa', 'mentor_zelia', 'head_mechanic_dito', 'co_driver_ines',
  'co_driver_fiona', 'co_driver_lucia', 'rival_driver_breno', 'rally_driver_man_07', 'rally_driver_woman_08',
  // The last 13 people of the same CC0 pack (fetched at build): the rest of the rally drivers and crew.
  'co_driver_cody', 'crowd_driver_man_blue_racing_suit', 'crowd_driver_woman_green_racing_suit', 'rally_driver_man_02',
  'rally_driver_man_03', 'rally_driver_man_04', 'rally_driver_man_08', 'rally_driver_woman_02', 'rally_driver_woman_03',
  'rally_driver_woman_04', 'rally_driver_woman_05', 'rally_driver_woman_06', 'rally_driver_woman_07',
];

// Outfit style -> GLB people that fit that look. The player keeps the built-in modelled rig.
// Uniform styles (officer, guard, corrections, fbi, swat, doctor, nurse, paramedic, judge) use ordinary GLB people
// plus their own uniform gear, which addUniformGear() attaches to the skeleton bones (see STYLE_GEAR below).
export const STYLE_MODELS: Partial<Record<string, string[]>> = {
  inmate: ['rally_driver_man_01', 'rally_driver_woman_01', 'co_driver_caetano'],
  casual: [
    'crowd_spectator_man_blue_tshirt', 'crowd_spectator_woman_green_polo', 'crowd_spectator_man_gray_jacket',
    'crowd_spectator_man_red_tshirt_shorts', 'crowd_spectator_woman_purple_jacket', 'crowd_spectator_man_white_polo',
    'crowd_spectator_woman_pink_tshirt', 'crowd_spectator_man_green_jacket_jeans', 'crowd_spectator_man_white_tshirt_beard',
    'crowd_spectator_man_red_shirt_cap', 'team_boss_rosa', 'radio_host_lu', 'driver_academy_head_rafa', 'mentor_zelia',
  ],
  street: [
    'crowd_spectator_man_red_shirt_cap', 'crowd_spectator_man_gray_jacket', 'crowd_spectator_man_green_jacket_jeans',
    'crowd_spectator_man_red_tshirt_shorts', 'crowd_spectator_man_white_tshirt_beard', 'crowd_spectator_woman_purple_jacket',
    'rival_driver_breno', 'rally_driver_man_07', 'rally_driver_woman_08', 'team_boss_rosa', 'radio_host_lu', 'privateer_team_founder_tiao',
    'rally_driver_man_02', 'rally_driver_man_04', 'rally_driver_woman_03', 'rally_driver_woman_06', 'crowd_driver_man_blue_racing_suit',
  ],
  business: ['crowd_spectator_man_navy_suit_tie', 'crowd_spectator_old_woman_navy_blazer', 'team_director_marta', 'rival_team_owner_augusto', 'privateer_team_founder_tiao'],
  luxury: ['crowd_spectator_man_navy_suit_tie', 'crowd_spectator_old_woman_navy_blazer', 'crowd_spectator_man_white_polo', 'team_director_marta', 'rival_team_owner_augusto'],
  coat: ['crowd_spectator_man_gray_jacket', 'crowd_spectator_man_green_jacket_bald', 'crowd_spectator_old_woman_navy_blazer', 'mentor_zelia', 'privateer_team_founder_tiao', 'team_director_marta'],
  workwear: [
    'crowd_marshal_man_orange_vest', 'crowd_marshal_man_red_vest', 'crowd_mechanic_man_navy_overalls',
    'crowd_worker_man_light_blue_shirt', 'crowd_mechanic_woman_orange_overalls',
    'head_mechanic_dito', 'co_driver_ines', 'co_driver_fiona', 'co_driver_lucia', 'co_driver_caetano',
    'co_driver_cody', 'crowd_driver_man_blue_racing_suit', 'crowd_driver_woman_green_racing_suit',
  ],
  worker: ['crowd_worker_man_light_blue_shirt', 'crowd_mechanic_man_navy_overalls', 'crowd_marshal_man_orange_vest', 'farmer_bento', 'head_mechanic_dito', 'co_driver_ines', 'co_driver_fiona', 'co_driver_caetano', 'co_driver_cody'],
  clerk: ['crowd_spectator_man_white_polo', 'crowd_worker_man_light_blue_shirt', 'crowd_spectator_woman_purple_jacket', 'radio_host_lu', 'driver_academy_head_rafa', 'team_boss_rosa', 'privateer_team_founder_tiao', 'rally_driver_woman_04', 'rally_driver_woman_07'],
  bartender: ['crowd_spectator_man_navy_suit_tie', 'crowd_spectator_woman_purple_jacket', 'team_boss_rosa', 'rival_team_owner_augusto'],
  homeless: [
    'crowd_spectator_old_man_straw_hat', 'crowd_spectator_old_man_green_tshirt_cap', 'crowd_spectator_old_man_blue_polo',
    'crowd_spectator_old_woman_headscarf', 'farmer_bento',
  ],
  gang: ['rally_driver_man_06', 'crowd_spectator_man_white_tshirt_beard', 'crowd_spectator_man_gray_jacket', 'rally_driver_man_05', 'crowd_spectator_man_red_shirt_cap', 'rival_driver_breno', 'rally_driver_man_07', 'rally_driver_woman_08', 'rally_driver_man_03', 'rally_driver_man_08', 'rally_driver_woman_02', 'rally_driver_woman_05'],
  // Uniformed roles: a plain-clothes base that the gear turns into a uniform.
  officer: ['crowd_spectator_man_navy_suit_tie', 'crowd_spectator_man_gray_jacket', 'crowd_spectator_man_blue_tshirt', 'crowd_spectator_man_white_polo'],
  guard: ['crowd_spectator_man_navy_suit_tie', 'crowd_spectator_man_gray_jacket', 'crowd_spectator_man_blue_tshirt', 'crowd_spectator_man_white_polo'],
  corrections: ['crowd_mechanic_man_navy_overalls', 'crowd_spectator_man_gray_jacket', 'crowd_mechanic_woman_orange_overalls'],
  swat: ['crowd_mechanic_man_navy_overalls', 'crowd_spectator_man_gray_jacket', 'rally_driver_man_03'],
  fbi: ['crowd_spectator_man_navy_suit_tie', 'crowd_spectator_old_woman_navy_blazer', 'team_director_marta', 'rival_team_owner_augusto', 'privateer_team_founder_tiao'],
  doctor: ['crowd_spectator_man_white_polo', 'crowd_spectator_old_woman_navy_blazer', 'team_director_marta', 'rival_team_owner_augusto', 'privateer_team_founder_tiao'],
  nurse: ['crowd_spectator_woman_green_polo', 'crowd_spectator_woman_pink_tshirt', 'team_boss_rosa', 'mentor_zelia', 'radio_host_lu', 'rally_driver_woman_07'],
  paramedic: ['crowd_mechanic_woman_orange_overalls', 'crowd_marshal_man_orange_vest', 'crowd_marshal_man_red_vest', 'crowd_mechanic_man_navy_overalls', 'co_driver_caetano'],
  lawyer: ['crowd_spectator_man_navy_suit_tie', 'crowd_spectator_old_woman_navy_blazer', 'team_director_marta', 'rival_team_owner_augusto', 'privateer_team_founder_tiao'],
  judge: ['crowd_spectator_old_woman_navy_blazer', 'crowd_spectator_man_navy_suit_tie', 'team_director_marta'],
};
