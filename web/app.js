(() => {
    const resource = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'craft_arm';
    const nui = (name, data = {}) => fetch(`https://${resource}/${name}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(data)
    }).then(response => response.json()).catch(() => ({ ok: false, code: 'nui_error' }));

    const $ = selector => document.querySelector(selector);
    const workbench = $('#workbench'), craftGame = $('#craft-game'), recipeList = $('#recipe-list');
    const ingredients = $('#ingredients'), unlockButton = $('#unlock-button'), craftButton = $('#craft-button');
    const claimButton = $('#claim-button'), schemaSlot = $('#schema-slot'), recipeState = $('#recipe-state');
    const canvas = $('#craft-canvas'), stageTitle = $('#stage-title'), stageIndex = $('#stage-index');
    const stageObjective = $('#stage-objective'), progress = $('#craft-progress');
    const progressLabel = $('#craft-progress-label'), gameMessage = $('#game-message');

    let tableData = null, selectedRecipeId = 'sns_pistol', game = null, frame = 0;
    let gameStartedAt = 0, minimumDuration = 18, completing = false;

    const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
    const visible = (element, state) => { element.classList.toggle('hidden', !state); element.setAttribute('aria-hidden', String(!state)); };
    const recipeAsset = recipe => recipe.gameType === 'ammo' ? 'assets/ammo-45.png' : 'assets/sns-pistol.png';
    const selectedRecipe = () => tableData?.recipes?.find(recipe => recipe.id === selectedRecipeId) || tableData?.recipes?.[0];

    function renderRecipeCards() {
        recipeList.innerHTML = '';
        for (const recipe of tableData.recipes) {
            const ammoCount = Number(recipe.outputAmount) || 12;
            const button = document.createElement('button');
            button.className = `recipe-card${recipe.id === selectedRecipeId ? ' selected' : ''}${recipe.learned ? '' : ' locked'}`;
            button.innerHTML = `<img src="${recipeAsset(recipe)}" alt=""><span><small>${recipe.gameType === 'ammo' ? `MUNITIONS · LOT DE ${ammoCount}` : 'ARME DE POING'}</small><strong>${escapeHtml(recipe.name)}</strong><span>${recipe.learned ? 'Recette disponible' : 'Schéma requis'}</span></span>`;
            button.addEventListener('click', () => { selectedRecipeId = recipe.id; renderTable(tableData); });
            recipeList.appendChild(button);
        }
    }

    function renderRecipeDetail(recipe) {
        $('#selected-kind').textContent = recipe.gameType === 'ammo' ? `MUNITIONS · ${Number(recipe.outputAmount) || 12} CARTOUCHES` : 'ARME DE POING';
        $('#selected-name').textContent = recipe.name;
        $('#selected-description').textContent = recipe.description;
        $('#selected-image').src = recipeAsset(recipe);
        ingredients.innerHTML = '';
        for (const ingredient of recipe.ingredients) {
            const row = document.createElement('div');
            row.className = `ingredient${ingredient.enough ? ' enough' : ''}`;
            row.innerHTML = `<span class="material-icon"></span><div><strong>${escapeHtml(ingredient.label)}</strong><small>${escapeHtml(ingredient.item)}</small></div><span class="ingredient-count">${Number(ingredient.owned) || 0} / ${Number(ingredient.count) || 0}</span>`;
            ingredients.appendChild(row);
        }
        const enough = recipe.ingredients.every(item => item.enough);
        craftButton.disabled = !recipe.learned || !enough || tableData.pending;
        craftButton.textContent = !recipe.learned ? 'Schéma requis' : (!enough ? 'Matériaux insuffisants' : `Fabriquer ${recipe.name}`);
    }

    function renderBlueprint(recipe) {
        const ammo = recipe.gameType === 'ammo';
        const ammoCount = Number(recipe.outputAmount) || 12;
        $('#blueprint-image').src = recipeAsset(recipe);
        $('#blueprint-image').classList.toggle('ammo-blueprint', ammo);
        $('#blueprint-image-secondary').classList.toggle('hidden', !ammo);
        $('#blueprint-plan').textContent = ammo ? 'PLAN DE FABRICATION 02' : 'PLAN DE FABRICATION 01';
        $('#blueprint-title').textContent = recipe.name;
        $('#blueprint-subtitle').textContent = ammo ? `${ammoCount} cartouches · Mini-jeu de six douilles` : 'Canon · carcasse · chargeur · assemblage final';
        $('#dimension-top').textContent = ammo ? `LOT DE ${ammoCount}` : '156 mm';
        $('#dimension-side').textContent = ammo ? '.45 ACP' : '102 mm';
    }

    function renderTable(data) {
        tableData = data;
        if (!data.recipes.some(recipe => recipe.id === selectedRecipeId)) selectedRecipeId = data.recipes[0].id;
        $('#table-label').textContent = data.label;
        $('#schema-name').textContent = data.schema.name || 'Schéma SNS Pistolet';
        schemaSlot.classList.toggle('learned', data.schema.learned);
        recipeState.classList.toggle('learned', data.schema.learned);
        recipeState.textContent = data.schema.learned ? 'SCHÉMA MÉMORISÉ' : 'SCHÉMA VERROUILLÉ';
        $('#schema-help').textContent = data.schema.learned ? 'SNS Pistol et .45 ACP accessibles à tous sur cette table.' : (data.schema.hasItem ? 'Schéma détecté : il débloquera les deux recettes.' : 'Débloque l’arme et ses munitions sur cette table.');
        unlockButton.disabled = data.schema.learned || !data.schema.hasItem;
        unlockButton.textContent = data.schema.learned ? 'Enregistré' : 'Insérer';
        renderRecipeCards();
        renderRecipeDetail(selectedRecipe());
        renderBlueprint(selectedRecipe());
        claimButton.classList.toggle('hidden', !data.pending);
    }

    function openWorkbench(data) { renderTable(data); visible(craftGame, false); visible(workbench, true); }
    async function refreshTable() { const response = await nui('refreshTable'); if (response?.ok) renderTable(response); return response; }
    function destroyGame() { cancelAnimationFrame(frame); game?.destroy?.(); game = null; completing = false; visible(gameMessage, false); visible(craftGame, false); }

    async function resolveCraft() {
        if (completing) return;
        completing = true;
        const elapsed = (performance.now() - gameStartedAt) / 1000;
        const remaining = Math.max(0, minimumDuration - elapsed);
        if (remaining > 0) {
            gameMessage.textContent = `Contrôle final… ${Math.ceil(remaining)} s`;
            visible(gameMessage, true);
            await new Promise(resolve => setTimeout(resolve, remaining * 1000 + 180));
        }
        let response = await nui('completeCraft');
        if (response?.code === 'too_fast') { await new Promise(resolve => setTimeout(resolve, 1300)); response = await nui('completeCraft'); }
        if (response?.ok) {
            gameMessage.textContent = `${response.label || 'Fabrication'} terminée`;
            visible(gameMessage, true);
            setTimeout(async () => { destroyGame(); await refreshTable(); visible(workbench, true); }, 950);
        } else if (response?.pending) {
            gameMessage.textContent = 'Fabrication terminée — inventaire plein';
            visible(gameMessage, true);
            setTimeout(async () => { destroyGame(); await refreshTable(); visible(workbench, true); }, 1100);
        } else {
            completing = false; gameMessage.textContent = 'Validation refusée'; visible(gameMessage, true);
        }
    }

    function startGame(response) {
        visible(workbench, false); visible(craftGame, true); visible(gameMessage, false);
        gameStartedAt = performance.now(); minimumDuration = Number(response.minimumDuration) || 18;
        const host = {
            stage(index, title, objective) { stageIndex.textContent = `ÉTAPE ${index}`; stageTitle.textContent = title; stageObjective.textContent = objective; },
            progress(value, label) { const amount = Math.max(0, Math.min(100, Number(value) || 0)); progress.style.width = `${amount}%`; progressLabel.textContent = label || `${Math.round(amount)}%`; },
            success: resolveCraft
        };
        game = new window.CraftArmForge(canvas, host, { mode: response.gameType || 'weapon' });
        const loop = time => { if (!game) return; game.update(time / 1000); game.render(); frame = requestAnimationFrame(loop); };
        frame = requestAnimationFrame(loop);
    }

    $('#close-workbench').addEventListener('click', () => nui('close'));
    $('#cancel-game').addEventListener('click', async () => { if (completing) return; await nui('cancelCraft'); destroyGame(); visible(workbench, false); });
    unlockButton.addEventListener('click', async () => { if (!tableData || unlockButton.disabled) return; unlockButton.disabled = true; unlockButton.textContent = 'Lecture…'; await nui('unlockRecipe', { schemaId: tableData.schema.id }); await refreshTable(); });
    craftButton.addEventListener('click', async () => { const recipe = selectedRecipe(); if (!recipe || craftButton.disabled) return; craftButton.disabled = true; craftButton.textContent = 'Préparation…'; const response = await nui('startCraft', { recipeId: recipe.id }); if (response?.ok) startGame(response); else await refreshTable(); });
    claimButton.addEventListener('click', async () => { claimButton.disabled = true; const response = await nui('claimCraft'); claimButton.disabled = false; if (response?.ok) await refreshTable(); });

    window.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || completing) return;
        if (!craftGame.classList.contains('hidden')) { nui('cancelCraft'); destroyGame(); }
        else if (!workbench.classList.contains('hidden')) nui('close');
    });
    window.addEventListener('message', event => { const message = event.data || {}; if (message.action === 'openWorkbench') openWorkbench(message.data); if (message.action === 'closeAll') { destroyGame(); visible(workbench, false); } });

    if (!window.invokeNative) {
        const previewParams = new URLSearchParams(location.search);
        const preview = previewParams.get('preview');
        const example = { ok: true, tableId: 1, label: 'Établi clandestin', pending: false, schema: { id: 'sns', name: 'Schéma SNS Pistolet', item: 'schémassnspistol', learned: preview !== 'locked', hasItem: true }, recipes: [
            { id: 'sns_pistol', name: 'SNS Pistol', description: 'Arme compacte assemblée artisanalement.', gameType: 'weapon', learned: preview !== 'locked', ingredients: [{ item: 'ferraille', label: 'Ferraille', count: 10, owned: 14, enough: true }, { item: 'matérielmilitaire', label: 'Matériel militaire', count: 5, owned: 7, enough: true }, { item: 'poudreàcanon', label: 'Poudre à canon', count: 10, owned: 12, enough: true }] },
            { id: 'ammo_45', name: '.45 ACP', description: 'Douze cartouches, soit deux chargeurs standards complets du SNS Pistol.', gameType: 'ammo', outputAmount: 12, learned: preview !== 'locked', ingredients: [{ item: 'matérielmilitaire', label: 'Matériel militaire', count: 4, owned: 7, enough: true }, { item: 'poudreàcanon', label: 'Poudre à canon', count: 12, owned: 12, enough: true }] }
        ] };
        if (preview === 'workbench' || preview === 'locked') openWorkbench(example);
        if (preview === 'game' || preview === 'ammo') {
            tableData = example;
            startGame({ minimumDuration: 1, gameType: preview === 'ammo' ? 'ammo' : 'weapon' });
            const stage = previewParams.get('stage');
            if (stage && game) game.change(stage);
        }
    }
})();
