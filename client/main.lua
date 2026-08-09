local runtime = nil
local spawnedTables = {}
local activeTableId = nil
local craftToken = nil
local crafting = false

local function notify(description, kind)
    lib.notify({ title = 'Craft Arm', description = description, type = kind or 'inform' })
end

local function messageForCode(code, response)
    local messages = {
        invalid_table = Config.Locale.invalidTable,
        invalid_recipe = Config.Locale.invalidRecipe,
        too_far = Config.Locale.tooFar,
        schema_missing = Config.Locale.schemaMissing,
        already_learned = Config.Locale.alreadyLearned,
        missing_ingredients = Config.Locale.missingIngredients,
        craft_busy = Config.Locale.craftBusy,
        recipe_locked = 'Le schéma doit être enregistré dans cette table.',
        invalid_session = 'Session de fabrication invalide.',
        too_fast = 'Fabrication validée trop rapidement.',
        inventory_full = Config.Locale.inventoryFull,
        inventory_error = "L'inventaire a refusé la transaction.",
        no_permission = Config.Locale.noPermission,
        table_busy = 'Une fabrication utilise actuellement cette table.',
        save_failed = 'La sauvegarde a échoué.',
        rate_limit = 'Veuillez patienter un instant.'
    }
    local message = messages[code] or 'Action impossible.'
    if code == 'no_permission' and response and response.group then message = ('%s Groupe : %s.'):format(message, response.group) end
    return message
end

local function vec(coords)
    return vec3(tonumber(coords.x) or 0.0, tonumber(coords.y) or 0.0, tonumber(coords.z) or 0.0)
end

local function requestModel(model)
    local hash = type(model) == 'number' and model or joaat(model)
    if not IsModelInCdimage(hash) or not IsModelValid(hash) then return nil end
    RequestModel(hash)
    local timeout = GetGameTimer() + 8000
    while not HasModelLoaded(hash) and GetGameTimer() < timeout do Wait(50) end
    return HasModelLoaded(hash) and hash or nil
end

local function closeWorkbench(cancelCraft)
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'closeAll' })
    DisplayRadar(true)
    if cancelCraft and craftToken then
        local token = craftToken
        craftToken = nil
        crafting = false
        CreateThread(function()
            lib.callback.await('craftarm:server:cancelCraft', false, token)
            notify(Config.Locale.craftCancelled, 'error')
        end)
    elseif not crafting then
        activeTableId = nil
    end
end

local function openWorkbench(tableId)
    if crafting then return end
    CreateThread(function()
        local response = lib.callback.await('craftarm:server:getTable', false, tableId)
        if not response or not response.ok then notify(messageForCode(response and response.code, response), 'error'); return end
        activeTableId = tableId
        SetNuiFocus(true, true)
        SendNUIMessage({ action = 'openWorkbench', data = response })
    end)
end

local function cleanupTables()
    for id, entry in pairs(spawnedTables) do
        if entry.entity and DoesEntityExist(entry.entity) then
            exports.ox_target:removeLocalEntity(entry.entity, ('craftarm_table_%s'):format(id))
            SetEntityAsMissionEntity(entry.entity, true, true)
            DeleteEntity(entry.entity)
        end
    end
    spawnedTables = {}
end

local function spawnTables()
    cleanupTables()
    if not runtime then return end
    for i = 1, #runtime.tables do
        local data = runtime.tables[i]
        CreateThread(function()
            local hash = requestModel(data.model)
            if not hash then print(('[craft_arm] Modèle invalide pour la table #%s: %s'):format(data.id, data.model)); return end
            local c = data.coords
            local entity = CreateObjectNoOffset(hash, c.x, c.y, c.z, false, false, false)
            SetModelAsNoLongerNeeded(hash)
            if not entity or entity == 0 then return end
            SetEntityHeading(entity, data.heading)
            FreezeEntityPosition(entity, true)
            SetEntityInvincible(entity, true)
            SetEntityAsMissionEntity(entity, true, true)
            local optionName = ('craftarm_table_%s'):format(data.id)
            exports.ox_target:addLocalEntity(entity, {
                {
                    name = optionName,
                    icon = 'fa-solid fa-screwdriver-wrench',
                    label = Config.Locale.target,
                    distance = Config.Interaction.targetDistance,
                    onSelect = function() openWorkbench(data.id) end
                }
            })
            spawnedTables[data.id] = { entity = entity, data = data }
        end)
    end
end

RegisterNetEvent('craftarm:client:syncTables', function(config)
    runtime = config
    spawnTables()
end)

RegisterNUICallback('close', function(_, cb)
    cb({ ok = true })
    closeWorkbench(crafting)
end)

RegisterNUICallback('unlockRecipe', function(data, cb)
    CreateThread(function()
        if not activeTableId then cb({ ok = false, code = 'invalid_table' }); return end
        local response = lib.callback.await('craftarm:server:unlockRecipe', false, activeTableId, data and data.recipeId)
        cb(response or { ok = false })
        if response and response.ok then notify(Config.Locale.schemaLearned, 'success')
        else notify(messageForCode(response and response.code, response), 'error') end
    end)
end)

RegisterNUICallback('refreshTable', function(_, cb)
    CreateThread(function()
        local response = activeTableId and lib.callback.await('craftarm:server:getTable', false, activeTableId) or nil
        cb(response or { ok = false, code = 'invalid_table' })
    end)
end)

RegisterNUICallback('startCraft', function(data, cb)
    CreateThread(function()
        if not activeTableId or crafting then cb({ ok = false, code = 'craft_busy' }); return end
        local response = lib.callback.await('craftarm:server:startCraft', false, activeTableId, data and data.recipeId)
        if response and response.ok then
            craftToken = response.token
            crafting = true
            DisplayRadar(false)
            notify(Config.Locale.craftStarted, 'success')
        else
            notify(messageForCode(response and response.code, response), 'error')
        end
        cb(response or { ok = false })
    end)
end)

RegisterNUICallback('completeCraft', function(data, cb)
    CreateThread(function()
        if not activeTableId or not craftToken then cb({ ok = false, code = 'invalid_session' }); return end
        local response = lib.callback.await('craftarm:server:completeCraft', false, activeTableId, craftToken)
        if response and response.ok then
            craftToken = nil
            crafting = false
            notify(Config.Locale.craftSuccess, 'success')
        elseif response and response.pending then
            crafting = false
            notify(Config.Locale.inventoryFull, 'error')
        else
            notify(messageForCode(response and response.code, response), 'error')
        end
        DisplayRadar(true)
        cb(response or { ok = false })
    end)
end)

RegisterNUICallback('claimCraft', function(_, cb)
    CreateThread(function()
        local response = activeTableId and lib.callback.await('craftarm:server:claimCraft', false, activeTableId) or nil
        if response and response.ok then craftToken = nil; crafting = false; notify(Config.Locale.craftSuccess, 'success')
        else notify(messageForCode(response and response.code, response), 'error') end
        cb(response or { ok = false })
    end)
end)

RegisterNUICallback('cancelCraft', function(_, cb)
    local token = craftToken
    craftToken = nil
    crafting = false
    activeTableId = nil
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'closeAll' })
    DisplayRadar(true)
    cb({ ok = true })
    if token then
        CreateThread(function()
            lib.callback.await('craftarm:server:cancelCraft', false, token)
            notify(Config.Locale.craftCancelled, 'error')
        end)
    end
end)

local function validateObjectModel(model)
    local hash = requestModel(model)
    if not hash then return false end
    local valid = not IsModelAPed(hash) and not IsModelAVehicle(hash)
    SetModelAsNoLongerNeeded(hash)
    return valid
end

local function createPreview(model, coords, heading)
    local hash = requestModel(model)
    if not hash then return nil end
    local entity = CreateObjectNoOffset(hash, coords.x, coords.y, coords.z, false, false, false)
    SetModelAsNoLongerNeeded(hash)
    if not entity or entity == 0 then return nil end
    SetEntityInvincible(entity, true)
    SetEntityCollision(entity, false, false)
    SetEntityAlpha(entity, Config.Creator.previewAlpha, false)
    SetEntityHeading(entity, heading)
    FreezeEntityPosition(entity, true)
    return entity
end

local function raycastPlacement(model)
    Wait(250)
    local heading = GetEntityHeading(cache.ped)
    local preview, selected
    lib.showTextUI(Config.Locale.raycastHelp, { position = 'right-center', icon = 'crosshairs' })
    while true do
        Wait(0)
        local hit, _, coords = lib.raycast.fromCamera(Config.Creator.raycastFlags, 4, Config.Creator.raycastDistance)
        local valid = hit and coords and #(GetEntityCoords(cache.ped) - coords) <= Config.Creator.raycastDistance + 1.0
        if IsControlJustPressed(0, 174) then heading = (heading + Config.Creator.rotationStep) % 360.0 end
        if IsControlJustPressed(0, 175) then heading = (heading - Config.Creator.rotationStep) % 360.0 end
        if valid then
            if not preview then preview = createPreview(model, coords, heading) end
            if preview and DoesEntityExist(preview) then
                SetEntityVisible(preview, true, false)
                SetEntityCoordsNoOffset(preview, coords.x, coords.y, coords.z, false, false, false)
                SetEntityHeading(preview, heading)
            end
        elseif preview and DoesEntityExist(preview) then
            SetEntityVisible(preview, false, false)
        end
        if valid and IsControlJustReleased(0, 38) then
            selected = { coords = { x = coords.x, y = coords.y, z = coords.z }, heading = heading, model = model }
            break
        end
        if IsControlJustReleased(0, 177) then break end
    end
    lib.hideTextUI()
    if preview and DoesEntityExist(preview) then DeleteEntity(preview) end
    return selected
end

local function creatorSave(kind, payload)
    local response = lib.callback.await('craftarm:server:creatorSave', false, kind, payload)
    if response and response.ok then runtime = response.config; notify(Config.Locale.creatorSaved, 'success')
    else notify(messageForCode(response and response.code, response), 'error') end
    return response and response.ok
end

local openCreator

local function placeTable()
    local s = runtime.settings
    local input = lib.inputDialog('Nouvelle table de fabrication', {
        { type = 'input', label = 'Nom de la table', default = s.tableLabel, required = true },
        { type = 'input', label = 'Modèle du prop', default = s.tableModel, required = true }
    })
    if not input then openCreator(); return end
    local model = tostring(input[2]):lower()
    if not validateObjectModel(model) then notify('Modèle de prop invalide.', 'error'); openCreator(); return end
    local placement = raycastPlacement(model)
    if placement then placement.label = input[1]; creatorSave('table', placement) end
    openCreator()
end

local function editSettings()
    local s = runtime.settings
    local input = lib.inputDialog('Configuration Craft Arm', {
        { type = 'input', label = 'Prop par défaut', default = s.tableModel, required = true },
        { type = 'input', label = 'Nom par défaut', default = s.tableLabel, required = true },
        { type = 'input', label = 'Item du schéma SNS', default = s.schemaItem, required = true },
        { type = 'input', label = 'Item SNS Pistol donné', default = s.outputItem, required = true },
        { type = 'input', label = 'Item ferraille', default = s.scrapItem, required = true },
        { type = 'input', label = 'Item matériel militaire', default = s.militaryItem, required = true },
        { type = 'input', label = 'Item poudre à canon', default = s.powderItem, required = true }
    })
    if input then
        if not validateObjectModel(tostring(input[1]):lower()) then notify('Modèle de prop invalide.', 'error')
        else
            creatorSave('settings', { tableModel = input[1], tableLabel = input[2], schemaItem = input[3], outputItem = input[4], scrapItem = input[5], militaryItem = input[6], powderItem = input[7] })
        end
    end
    openCreator()
end

local function deleteTableMenu()
    local options = {}
    local player = GetEntityCoords(cache.ped)
    for i = 1, #runtime.tables do
        local data = runtime.tables[i]
        local meters = #(player - vec(data.coords))
        options[#options + 1] = {
            title = ('%s — #%s'):format(data.label, data.id),
            description = ('Distance : %.1f m | Schéma SNS : %s'):format(meters, data.recipes and data.recipes.sns_pistol and 'appris' or 'non appris'),
            icon = 'trash',
            iconColor = '#cf554d',
            disabled = meters > Config.Creator.deleteSearchDistance,
            onSelect = function()
                local answer = lib.alertDialog({ header = ('Supprimer %s ?'):format(data.label), content = 'La mémoire des schémas de cette table sera supprimée.', centered = true, cancel = true })
                if answer == 'confirm' then
                    local response = lib.callback.await('craftarm:server:creatorDelete', false, data.id)
                    if response and response.ok then runtime = response.config; notify(Config.Locale.creatorDeleted, 'success')
                    else notify(messageForCode(response and response.code, response), 'error') end
                end
                openCreator()
            end
        }
    end
    if #options == 0 then options[1] = { title = 'Aucune table placée', disabled = true, icon = 'circle-info' } end
    lib.registerContext({ id = 'craftarm_delete', title = 'Supprimer une table', menu = 'craftarm_creator', options = options })
    lib.showContext('craftarm_delete')
end

openCreator = function()
    lib.registerContext({
        id = 'craftarm_creator',
        title = 'Craft Arm Creator',
        options = {
            { title = 'Placer une table', description = 'Placement précis par raycast avec aperçu du prop.', icon = 'hammer', onSelect = placeTable },
            { title = 'Supprimer une table', description = ('%s table(s) enregistrée(s).'):format(#runtime.tables), icon = 'trash', onSelect = deleteTableMenu },
            { title = 'Configuration générale', description = 'Prop, schéma, matériaux et item final.', icon = 'sliders', onSelect = editSettings }
        }
    })
    lib.showContext('craftarm_creator')
end

RegisterCommand(Config.Commands.creator, function()
    CreateThread(function()
        local allowed, group = lib.callback.await('craftarm:server:isAdmin', false)
        if not allowed then notify(('%s Groupe : %s.'):format(Config.Locale.noPermission, group or 'inconnu'), 'error'); return end
        if not runtime then runtime = lib.callback.await('craftarm:server:getConfig', false) end
        openCreator()
    end)
end, false)

CreateThread(function()
    runtime = lib.callback.await('craftarm:server:getConfig', false)
    spawnTables()
end)

AddEventHandler('onResourceStop', function(stopped)
    if stopped ~= GetCurrentResourceName() then return end
    SetNuiFocus(false, false)
    DisplayRadar(true)
    cleanupTables()
end)
