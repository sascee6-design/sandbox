use bevy::{prelude::*, window::PresentMode};

#[inline(always)]
fn spawn_camera(mut commands: Commands) {
    commands.spawn(Camera2d);
}

#[bevy_main]
pub fn main() {
    let window = Window {
        title: String::from("Arxumbra"),
        present_mode: PresentMode::AutoVsync,
        ..Default::default()
    };
    App::new()
        .insert_resource(ClearColor(Color::BLACK))
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(window),
            ..Default::default()
        }))
        .add_systems(Startup, spawn_camera)
        .run();
}
