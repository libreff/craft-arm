Config = {}

Config.Inventory = 'acn_inventory'

Config.Commands = {
    creator = 'craftarmcreator'
}

Config.AdminGroups = {
    admin = true,
    superadmin = true,
    owner = true,
    fondateur = true,
    responsable = true
}

Config.Creator = {
    raycastDistance = 40.0,
    raycastFlags = 497,
    rotationStep = 5.0,
    previewAlpha = 170,
    deleteSearchDistance = 150.0
}

Config.Interaction = {
    targetDistance = 2.2,
    serverDistance = 4.0
}

Config.Defaults = {
    tableModel = 'gr_prop_gr_bench_04b',
    tableLabel = 'Établi clandestin',
    scrapItem = 'ferraille',
    militaryItem = 'matérielmilitaire',
    powderItem = 'poudreàcanon'
}

-- Les schémas et les résultats sont définis dans le code du catalogue.
-- Ils ne sont volontairement pas modifiables depuis le Creator.
Config.Schemas = {
    sns = {
        id = 'sns',
        name = 'Schéma SNS Pistolet',
        item = 'schémassnspistol',
        recipes = { 'sns_pistol', 'ammo_45' }
    }
}

Config.Recipes = {
    sns_pistol = {
        id = 'sns_pistol',
        name = 'SNS Pistol',
        description = 'Arme compacte assemblée artisanalement.',
        schemaId = 'sns',
        gameType = 'weapon',
        outputItem = 'WEAPON_SNSPISTOL',
        outputAmount = 1,
        minimumDuration = 28,
        ingredients = {
            { item = Config.Defaults.scrapItem, label = 'Ferraille', count = 10 },
            { item = Config.Defaults.militaryItem, label = 'Matériel militaire', count = 5 },
            { item = Config.Defaults.powderItem, label = 'Poudre à canon', count = 10 }
        }
    },
    ammo_45 = {
        id = 'ammo_45',
        name = '.45 ACP',
        description = 'Douze cartouches, soit deux chargeurs standards complets du SNS Pistol.',
        schemaId = 'sns',
        gameType = 'ammo',
        outputItem = 'ammo-45',
        outputAmount = 12,
        minimumDuration = 18,
        ingredients = {
            { item = Config.Defaults.militaryItem, label = 'Matériel militaire', count = 4 },
            { item = Config.Defaults.powderItem, label = 'Poudre à canon', count = 12 }
        }
    }
}

Config.Locale = {
    target = 'Utiliser la table de fabrication',
    creatorSaved = 'Table sauvegardée.',
    creatorDeleted = 'Table supprimée.',
    noPermission = "Vous n'avez pas la permission ESX nécessaire.",
    tooFar = 'Vous êtes trop loin de la table.',
    invalidTable = 'Cette table est introuvable.',
    invalidRecipe = 'Cette recette est invalide.',
    schemaMissing = "Vous ne possédez pas le schéma nécessaire.",
    schemaLearned = 'La table mémorise maintenant ce schéma pour tous les joueurs.',
    alreadyLearned = 'Cette table connaît déjà ce schéma.',
    missingIngredients = 'Il manque des matériaux.',
    craftBusy = 'Une fabrication est déjà en cours.',
    craftStarted = 'Les matériaux ont été placés dans la table.',
    craftCancelled = 'Fabrication abandonnée. Les matériaux engagés sont perdus.',
    craftSuccess = 'Fabrication terminée et ajoutée à votre inventaire.',
    inventoryFull = "Libérez de la place puis récupérez l'arme sur cette table.",
    raycastHelp = '[E] Poser  |  [←/→] Rotation  |  [Retour] Annuler'
}
