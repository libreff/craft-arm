fx_version 'cerulean'
game 'gta5'

author 'La Quica'
description 'Craft Arm - tables de fabrication d armes persistantes'
version '1.0.0'

lua54 'yes'

shared_scripts {
    '@ox_lib/init.lua',
    'config.lua'
}

client_script 'client/main.lua'
server_script 'server/main.lua'

ui_page 'web/index.html'

files {
    'web/index.html',
    'web/style.css',
    'web/responsive.css',
    'web/app.js',
    'web/games/*.js',
    'web/assets/*'
}

dependencies {
    'es_extended',
    'ox_lib',
    'ox_target',
    'acn_inventory'
}
