use bevy::core_pipeline::tonemapping::{DebandDither, Tonemapping};
use bevy::prelude::*;
use bevy::render::RenderPlugin;
use bevy::render::settings::{WgpuFeatures, WgpuSettings};
use bevy::render::view::Msaa;
use bevy::winit::{UpdateMode, WinitSettings};
use core::time::Duration;

#[bevy_main]
pub fn main() {
    let idle = UpdateMode::reactive_low_power(Duration::from_secs(1));
    // A black clear needs no optional GPU features, and requesting everything the
    // driver advertises fails device creation on ARM64 software Vulkan.
    let gpu = WgpuSettings {
        features: WgpuFeatures::empty(),
        disabled_features: Some(WgpuFeatures::all()),
        ..default()
    };
    App::new()
        .insert_resource(ClearColor(Color::BLACK))
        .insert_resource(WinitSettings {
            focused_mode: idle,
            unfocused_mode: idle,
        })
        .add_plugins(
            DefaultPlugins
                .set(WindowPlugin {
                    primary_window: Some(Window {
                        title: "Arxumbra Daylight".into(),
                        fit_canvas_to_parent: true,
                        ..default()
                    }),
                    ..default()
                })
                .set(RenderPlugin {
                    render_creation: gpu.into(),
                    ..default()
                }),
        )
        .add_systems(Startup, |mut commands: Commands| {
            commands.spawn((
                Camera2d,
                Msaa::Off,
                Tonemapping::None,
                DebandDither::Disabled,
            ));
        })
        .run();
}
