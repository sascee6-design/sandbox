#![feature(portable_simd)]

use bevy::prelude::*;
use bevy::window::PresentMode;
use std::simd::f32x4;

const CHANNELS: usize = 4;
const AXES: usize = 4;

#[derive(Resource)]
#[repr(C, align(64))]
struct Daylight {
    rgba: [f32; CHANNELS],
    keys: [u8; AXES],
}

impl Daylight {
    #[inline(always)]
    const fn new() -> Self {
        Self {
            rgba: [0.012, 0.016, 0.029, 1.0],
            keys: [0; AXES],
        }
    }
}

#[inline(always)]
fn keyboard_state(keys: &ButtonInput<KeyCode>, out: &mut Daylight) {
    unsafe {
        let state = out.keys.as_mut_ptr();
        *state = (keys.pressed(KeyCode::KeyA) | keys.pressed(KeyCode::ArrowLeft)) as u8;
        *state.add(1) = (keys.pressed(KeyCode::KeyD) | keys.pressed(KeyCode::ArrowRight)) as u8;
        *state.add(2) = (keys.pressed(KeyCode::KeyW) | keys.pressed(KeyCode::ArrowUp)) as u8;
        *state.add(3) = (keys.pressed(KeyCode::KeyS) | keys.pressed(KeyCode::ArrowDown)) as u8;
        let x = (*state.add(1) as f32) - (*state as f32);
        let y = (*state.add(2) as f32) - (*state.add(3) as f32);
        let ax = x.abs();
        let ay = y.abs();
        let base = f32x4::from_array([0.012, 0.016, 0.029, 1.0]);
        let gain = f32x4::from_array([ax * 0.055, ay * 0.07, (ax + ay).min(1.0) * 0.08, 0.0]);
        out.rgba = (base + gain).to_array();
    }
}

#[inline(always)]
fn spawn_camera(mut commands: Commands) {
    commands.spawn(Camera2d);
}

#[inline(always)]
fn frame(
    time: Res<Time>,
    keys: Res<ButtonInput<KeyCode>>,
    mut daylight: ResMut<Daylight>,
    mut clear: ResMut<ClearColor>,
) {
    keyboard_state(&keys, &mut daylight);
    let pulse = (time.elapsed_secs() * 0.35).sin() * 0.004;
    let v = f32x4::from_array(daylight.rgba) + f32x4::from_array([pulse, pulse, pulse, 0.0]);
    let [r, g, b, a] = v.to_array();
    clear.0 = Color::srgba(r, g, b, a);
}

#[bevy_main]
pub fn main() {
    let window = Window {
        title: String::from("Arxumbra Daylight"),
        present_mode: PresentMode::AutoVsync,
        ..Default::default()
    };
    App::new()
        .insert_resource(Daylight::new())
        .insert_resource(ClearColor(Color::BLACK))
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(window),
            ..Default::default()
        }))
        .add_systems(Startup, spawn_camera)
        .add_systems(Update, frame)
        .run();
}
