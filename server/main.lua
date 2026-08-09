local ESX = exports.es_extended:getSharedObject()
local resourceName = GetCurrentResourceName()
-- SaveResourceFile ne crée pas toujours les sous-dossiers sur les hébergeurs FiveM.
-- Le fichier est donc conservé à la racine de la ressource et livré dès l'installation.
local dataFile = 'tables.json'
local legacyDataFile = 'data/tables.json'
local storageKey = ('%s:tables'):format(resourceName)

local runtime = {
    nextId = 1,
    tables = {},
    settings = {
        tableModel = Config.Defaults.tableModel,
        tableLabel = Config.Defaults.tableLabel,
        scrapItem = Config.Defaults.scrapItem,
        militaryItem = Config.Defaults.militaryItem,
        powderItem = Config.Defaults.powderItem
    }
}

local craftSessions = {}
local rateLimits = {}

math.randomseed(os.time())

local function copy(value)
    return json.decode(json.encode(value))
end

local function cleanText(value, fallback, maximum)
    value = tostring(value or ''):gsub('^%s+', ''):gsub('%s+$', '')
    if #value < 1 or #value > (maximum or 80) or value:find('%c') then return fallback end
    return value
end

local function cleanModel(value, fallback)
    value = tostring(value or ''):lower():gsub('[^%w_]', '')
    if #value < 2 or #value > 64 then return fallback end
    return value
end

local function cleanCoords(value)
    if type(value) ~= 'table' then return nil end
    local x, y, z = tonumber(value.x), tonumber(value.y), tonumber(value.z)
    if not x or not y or not z or math.abs(x) > 10000.0 or math.abs(y) > 10000.0 or math.abs(z) > 2000.0 then return nil end
    return { x = x + 0.0, y = y + 0.0, z = z + 0.0 }
end

local function getGroup(player)
    if not player then return 'user' end
    local group
    if type(player.getGroup) == 'function' then
        local ok, value = pcall(player.getGroup)
        if not ok then ok, value = pcall(player.getGroup, player) end
        if ok then group = value end
    end
    if not group and type(player.group) == 'string' then group = player.group end
    if not group and type(player.variables) == 'table' then group = player.variables.group end
    return tostring(group or 'user'):lower():gsub('^%s+', ''):gsub('%s+$', '')
end

local function isAdmin(source)
    if source == 0 then return true end
    return Config.AdminGroups[getGroup(ESX.GetPlayerFromId(source))] == true
end

local function limited(source, key, delay)
    local id = ('%s:%s'):format(source, key)
    local now = GetGameTimer()
    if rateLimits[id] and now - rateLimits[id] < delay then return true end
    rateLimits[id] = now
    return false
end

local function playerCoords(source)
    local ped = GetPlayerPed(source)
    return ped and ped ~= 0 and GetEntityCoords(ped) or nil
end

local function distance(a, b)
    if not a or not b then return 99999.0 end
    local dx = (tonumber(a.x) or 0.0) - (tonumber(b.x) or 0.0)
    local dy = (tonumber(a.y) or 0.0) - (tonumber(b.y) or 0.0)
    local dz = (tonumber(a.z) or 0.0) - (tonumber(b.z) or 0.0)
    return math.sqrt(dx * dx + dy * dy + dz * dz)
end

local function inventoryCount(source, item)
    local ok, count = pcall(function() return exports[Config.Inventory]:GetItemCount(source, item, nil) end)
    return ok and math.max(0, math.floor(tonumber(count) or 0)) or 0
end

local function addItem(source, item, count, metadata)
    local ok, result = pcall(function() return exports[Config.Inventory]:AddItem(source, item, count, metadata) end)
    return ok and result ~= false and result ~= nil
end

local function removeItem(source, item, count)
    local ok, result = pcall(function() return exports[Config.Inventory]:RemoveItem(source, item, count, nil) end)
    return ok and result ~= false and result ~= nil
end

local function saveRuntime()
    local ok, encoded = pcall(json.encode, runtime)
    if not ok or type(encoded) ~= 'string' then
        print(('[%s] Impossible d encoder la configuration des tables.'):format(resourceName))
        return false
    end

    -- Les KVP sont la persistance de secours native FiveM lorsque l'hébergeur
    -- monte les ressources en lecture seule. Ils sont propres à cette ressource.
    local kvpOk = pcall(SetResourceKvp, storageKey, encoded)
    local kvpWritten = kvpOk and GetResourceKvpString(storageKey) == encoded

    -- On maintient également le JSON lisible par l'administrateur lorsque le
    -- système de fichiers de l'hébergeur l'autorise.
    local fileOk, saved = pcall(SaveResourceFile, resourceName, dataFile, encoded, -1)
    local fileWritten = false
    if fileOk and saved ~= false then
        fileWritten = LoadResourceFile(resourceName, dataFile) == encoded
    end

    if not fileWritten and kvpWritten then
        print(('[%s] %s est en lecture seule : sauvegarde KVP active.'):format(resourceName, dataFile))
    end

    if not fileWritten and not kvpWritten then
        print(('[%s] Echec des sauvegardes JSON et KVP.'):format(resourceName))
        return false
    end

    return true
end

local function normalize(decoded)
    if type(decoded) ~= 'table' then return end
    runtime.nextId = math.max(1, math.floor(tonumber(decoded.nextId) or 1))
    local settings = type(decoded.settings) == 'table' and decoded.settings or {}
    runtime.settings = {
        tableModel = cleanModel(settings.tableModel, Config.Defaults.tableModel),
        tableLabel = cleanText(settings.tableLabel, Config.Defaults.tableLabel, 60),
        scrapItem = cleanText(settings.scrapItem, Config.Defaults.scrapItem),
        militaryItem = cleanText(settings.militaryItem, Config.Defaults.militaryItem),
        powderItem = cleanText(settings.powderItem, Config.Defaults.powderItem)
    }
    runtime.tables = {}
    if type(decoded.tables) ~= 'table' then return end
    for i = 1, #decoded.tables do
        local source = decoded.tables[i]
        local coords = source and cleanCoords(source.coords)
        local id = source and math.floor(tonumber(source.id) or 0) or 0
        if coords and id > 0 then
            local recipes = type(source.recipes) == 'table' and source.recipes or {}
            -- Migration v1 : un schéma SNS déjà mémorisé débloque aussi les .45 ACP.
            if recipes.sns_pistol == true then recipes.ammo_45 = true end
            runtime.tables[#runtime.tables + 1] = {
                id = id,
                coords = coords,
                heading = (tonumber(source.heading) or 0.0) % 360.0,
                model = cleanModel(source.model, runtime.settings.tableModel),
                label = cleanText(source.label, runtime.settings.tableLabel, 60),
                recipes = recipes
            }
        end
    end
end

do
    local raw = GetResourceKvpString(storageKey)
    if not raw or raw == '' then
        raw = LoadResourceFile(resourceName, dataFile)
    end
    if not raw or raw == '' then
        raw = LoadResourceFile(resourceName, legacyDataFile)
    end
    if raw and raw ~= '' then
        local ok, decoded = pcall(json.decode, raw)
        if ok then normalize(decoded) else print(('[%s] %s est invalide.'):format(resourceName, dataFile)) end
    end
end

local function findTable(id)
    id = math.floor(tonumber(id) or 0)
    for index = 1, #runtime.tables do
        if runtime.tables[index].id == id then return runtime.tables[index], index end
    end
end

local function nearTable(source, craftTable)
    return craftTable and distance(playerCoords(source), craftTable.coords) <= Config.Interaction.serverDistance
end

local function recipeFor(id)
    local base = Config.Recipes[tostring(id or '')]
    if not base then return nil end
    local recipe = copy(base)
    if recipe.id == 'sns_pistol' then
        recipe.ingredients = {
            { item = runtime.settings.scrapItem, label = 'Ferraille', count = 10 },
            { item = runtime.settings.militaryItem, label = 'Matériel militaire', count = 5 },
            { item = runtime.settings.powderItem, label = 'Poudre à canon', count = 10 }
        }
    elseif recipe.id == 'ammo_45' then
        recipe.ingredients = {
            { item = runtime.settings.militaryItem, label = 'Matériel militaire', count = 4 },
            { item = runtime.settings.powderItem, label = 'Poudre à canon', count = 12 }
        }
    end
    return recipe
end

local function recipeView(source, craftTable, recipe)
    local view = copy(recipe)
    view.learned = craftTable.recipes[recipe.id] == true
    for i = 1, #view.ingredients do
        view.ingredients[i].owned = inventoryCount(source, view.ingredients[i].item)
        view.ingredients[i].enough = view.ingredients[i].owned >= view.ingredients[i].count
    end
    return view
end

local function schemaView(source, craftTable)
    local schema = Config.Schemas.sns
    local learned = true
    for i = 1, #schema.recipes do
        if craftTable.recipes[schema.recipes[i]] ~= true then learned = false break end
    end
    return {
        id = schema.id,
        name = schema.name,
        item = schema.item,
        learned = learned,
        hasItem = inventoryCount(source, schema.item) > 0
    }
end

local function publishRuntime()
    TriggerClientEvent('craftarm:client:syncTables', -1, copy(runtime))
end

local function removeIngredients(source, ingredients)
    for i = 1, #ingredients do
        if inventoryCount(source, ingredients[i].item) < ingredients[i].count then return false, 'missing_ingredients' end
    end
    local removed = {}
    for i = 1, #ingredients do
        local ingredient = ingredients[i]
        if not removeItem(source, ingredient.item, ingredient.count) then
            for j = 1, #removed do addItem(source, removed[j].item, removed[j].count, { rollback = 'craft_arm' }) end
            return false, 'inventory_error'
        end
        removed[#removed + 1] = ingredient
    end
    return true
end

lib.callback.register('craftarm:server:getConfig', function()
    return copy(runtime)
end)

lib.callback.register('craftarm:server:isAdmin', function(source)
    return isAdmin(source), getGroup(ESX.GetPlayerFromId(source))
end)

lib.callback.register('craftarm:server:getTable', function(source, tableId)
    local craftTable = findTable(tableId)
    if not craftTable then return { ok = false, code = 'invalid_table' } end
    if not nearTable(source, craftTable) then return { ok = false, code = 'too_far' } end
    local session = craftSessions[source]
    return {
        ok = true,
        tableId = craftTable.id,
        label = craftTable.label,
        schema = schemaView(source, craftTable),
        recipes = {
            recipeView(source, craftTable, recipeFor('sns_pistol')),
            recipeView(source, craftTable, recipeFor('ammo_45'))
        },
        pending = session and session.tableId == craftTable.id and session.finished == true or false
    }
end)

lib.callback.register('craftarm:server:unlockRecipe', function(source, tableId, schemaId)
    if limited(source, 'unlock', 800) then return { ok = false, code = 'rate_limit' } end
    local craftTable = findTable(tableId)
    local schema = Config.Schemas[tostring(schemaId or '')]
    if not craftTable then return { ok = false, code = 'invalid_table' } end
    if not schema then return { ok = false, code = 'invalid_recipe' } end
    if not nearTable(source, craftTable) then return { ok = false, code = 'too_far' } end
    local alreadyLearned = true
    for i = 1, #schema.recipes do
        if craftTable.recipes[schema.recipes[i]] ~= true then alreadyLearned = false break end
    end
    if alreadyLearned then return { ok = false, code = 'already_learned' } end
    if inventoryCount(source, schema.item) < 1 then return { ok = false, code = 'schema_missing' } end
    if not removeItem(source, schema.item, 1) then return { ok = false, code = 'inventory_error' } end
    local previous = copy(craftTable.recipes)
    for i = 1, #schema.recipes do craftTable.recipes[schema.recipes[i]] = true end
    if not saveRuntime() then
        craftTable.recipes = previous
        addItem(source, schema.item, 1, { rollback = 'craft_arm_schema' })
        return { ok = false, code = 'save_failed' }
    end
    publishRuntime()
    return { ok = true }
end)

lib.callback.register('craftarm:server:startCraft', function(source, tableId, recipeId)
    if limited(source, 'start', 900) then return { ok = false, code = 'rate_limit' } end
    if craftSessions[source] then return { ok = false, code = 'craft_busy' } end
    local craftTable = findTable(tableId)
    local recipe = recipeFor(recipeId)
    if not craftTable then return { ok = false, code = 'invalid_table' } end
    if not recipe then return { ok = false, code = 'invalid_recipe' } end
    if not nearTable(source, craftTable) then return { ok = false, code = 'too_far' } end
    if craftTable.recipes[recipe.id] ~= true then return { ok = false, code = 'recipe_locked' } end
    local removed, code = removeIngredients(source, recipe.ingredients)
    if not removed then return { ok = false, code = code } end
    local token = ('craft:%s:%s:%s'):format(source, os.time(), math.random(100000, 999999))
    craftSessions[source] = { token = token, tableId = craftTable.id, recipeId = recipe.id, startedAt = GetGameTimer(), finished = false }
    return { ok = true, token = token, minimumDuration = recipe.minimumDuration, gameType = recipe.gameType, recipeId = recipe.id, recipeName = recipe.name }
end)

local function completeCraft(source, tableId, token)
    local session = craftSessions[source]
    if not session or session.token ~= token or session.tableId ~= math.floor(tonumber(tableId) or 0) then return { ok = false, code = 'invalid_session' } end
    local craftTable = findTable(session.tableId)
    local recipe = recipeFor(session.recipeId)
    if not craftTable or not recipe then craftSessions[source] = nil return { ok = false, code = 'invalid_session' } end
    if not nearTable(source, craftTable) then return { ok = false, code = 'too_far' } end
    if not session.finished then
        if GetGameTimer() - session.startedAt < recipe.minimumDuration * 1000 then return { ok = false, code = 'too_fast' } end
        session.finished = true
    end
    local identifier = GetPlayerIdentifierByType(source, 'license') or ('source:%s'):format(source)
    if not addItem(source, recipe.outputItem, recipe.outputAmount, { crafted = true, recipe = recipe.id, tableId = craftTable.id, crafter = identifier }) then
        return { ok = false, code = 'inventory_full', pending = true }
    end
    craftSessions[source] = nil
    return { ok = true, item = recipe.outputItem, amount = recipe.outputAmount, label = recipe.name }
end

lib.callback.register('craftarm:server:completeCraft', completeCraft)

lib.callback.register('craftarm:server:claimCraft', function(source, tableId)
    local session = craftSessions[source]
    if not session or not session.finished then return { ok = false, code = 'invalid_session' } end
    return completeCraft(source, tableId, session.token)
end)

lib.callback.register('craftarm:server:cancelCraft', function(source, token)
    local session = craftSessions[source]
    if not session or session.token ~= token or session.finished then return false end
    craftSessions[source] = nil
    return true
end)

lib.callback.register('craftarm:server:creatorSave', function(source, kind, payload)
    if not isAdmin(source) then return { ok = false, code = 'no_permission', group = getGroup(ESX.GetPlayerFromId(source)) } end
    if limited(source, 'creator', 300) then return { ok = false, code = 'rate_limit' } end
    if kind == 'settings' then
        if type(payload) ~= 'table' then return { ok = false, code = 'invalid' } end
        local current = copy(runtime.settings)
        runtime.settings = {
            tableModel = cleanModel(payload.tableModel, current.tableModel),
            tableLabel = cleanText(payload.tableLabel, current.tableLabel, 60),
            scrapItem = cleanText(payload.scrapItem, current.scrapItem),
            militaryItem = cleanText(payload.militaryItem, current.militaryItem),
            powderItem = cleanText(payload.powderItem, current.powderItem)
        }
        if not saveRuntime() then
            runtime.settings = current
            return { ok = false, code = 'save_failed' }
        end
    elseif kind == 'table' then
        local coords = cleanCoords(payload and payload.coords)
        if not coords or distance(playerCoords(source), coords) > Config.Creator.raycastDistance + 5.0 then return { ok = false, code = 'too_far' } end
        local id = runtime.nextId
        runtime.nextId = id + 1
        runtime.tables[#runtime.tables + 1] = {
            id = id,
            coords = coords,
            heading = (tonumber(payload.heading) or 0.0) % 360.0,
            model = cleanModel(payload.model, runtime.settings.tableModel),
            label = cleanText(payload.label, runtime.settings.tableLabel, 60),
            recipes = {}
        }
        if not saveRuntime() then
            runtime.nextId = id
            runtime.tables[#runtime.tables] = nil
            return { ok = false, code = 'save_failed' }
        end
    else
        return { ok = false, code = 'invalid' }
    end
    publishRuntime()
    return { ok = true, config = copy(runtime) }
end)

lib.callback.register('craftarm:server:creatorDelete', function(source, tableId)
    if not isAdmin(source) then return { ok = false, code = 'no_permission' } end
    local craftTable, index = findTable(tableId)
    if not craftTable then return { ok = false, code = 'invalid_table' } end
    for _, session in pairs(craftSessions) do
        if session.tableId == craftTable.id then return { ok = false, code = 'table_busy' } end
    end
    table.remove(runtime.tables, index)
    if not saveRuntime() then table.insert(runtime.tables, index, craftTable) return { ok = false, code = 'save_failed' } end
    publishRuntime()
    return { ok = true, config = copy(runtime) }
end)

AddEventHandler('playerDropped', function()
    craftSessions[source] = nil
    for key in pairs(rateLimits) do
        if key:sub(1, #tostring(source) + 1) == tostring(source) .. ':' then rateLimits[key] = nil end
    end
end)
