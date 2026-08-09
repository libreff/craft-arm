(() => {
    const resource = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'craft_arm';
    const nui = (name, data = {}) => fetch(`https://${resource}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(data)
    }).then(response => response.json()).catch(() => ({ ok: false, code: 'nui_error' }));

    const workbench = document.querySelector('#workbench');
    const craftGame = document.querySelector('#craft-game');
    const ingredients = document.querySelector('#ingredients');
    const unlockButton = document.querySelector('#unlock-button');
    const craftButton = document.querySelector('#craft-button');
    const claimButton = document.querySelector('#claim-button');
    const schemaSlot = document.querySelector('#schema-slot');
    const recipeState = document.querySelector('#recipe-state');
    const canvas = document.querySelector('#craft-canvas');
    const stageTitle = document.querySelector('#stage-title');
    const stageIndex = document.querySelector('#stage-index');
    const stageObjective = document.querySelector('#stage-objective');
    const progress = document.querySelector('#craft-progress');
    const progressLabel = document.querySelector('#craft-progress-label');
    const gameMessage = document.querySelector('#game-message');

    let tableData = null;
    let game = null;
    let frame = 0;
    let gameStartedAt = 0;
    let minimumDuration = 28;
    let completing = false;

    const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);

    const visible = (element, state) => {
        element.classList.toggle('hidden', !state);
        element.setAttribute('aria-hidden', String(!state));
    };

    function renderTable(data) {
        tableData = data;
        const recipe = data.recipe;
        document.querySelector('#table-label').textContent = data.label;
        document.querySelector('#schema-name').textContent = recipe.schemaItem;
        schemaSlot.classList.toggle('learned', recipe.learned);
        recipeState.classList.toggle('learned', recipe.learned);
        recipeState.textContent = recipe.learned ? 'SCHÉMA MÉMORISÉ' : 'SCHÉMA VERROUILLÉ';
        document.querySelector('#schema-help').textContent = recipe.learned ? 'Accessible définitivement à tous sur cette table.' : (recipe.hasSchema ? 'Schéma détecté dans votre inventaire.' : 'Vous ne possédez pas ce schéma.');
        unlockButton.disabled = recipe.learned || !recipe.hasSchema;
        unlockButton.textContent = recipe.learned ? 'Enregistré' : 'Insérer';

        ingredients.innerHTML = '';
        for (const ingredient of recipe.ingredients) {
            const row = document.createElement('div');
            row.className = `ingredient${ingredient.enough ? ' enough' : ''}`;
            row.innerHTML = `<span class="material-icon"></span><div><strong>${escapeHtml(ingredient.label)}</strong><small>${escapeHtml(ingredient.item)}</small></div><span class="ingredient-count">${Number(ingredient.owned) || 0} / ${Number(ingredient.count) || 0}</span>`;
            ingredients.appendChild(row);
        }
        const enough = recipe.ingredients.every(item => item.enough);
        craftButton.disabled = !recipe.learned || !enough || data.pending;
        craftButton.textContent = !recipe.learned ? 'Schéma requis' : (!enough ? 'Matériaux insuffisants' : 'Commencer la fabrication');
        claimButton.classList.toggle('hidden', !data.pending);
    }

    function openWorkbench(data) {
        renderTable(data);
        visible(craftGame, false);
        visible(workbench, true);
    }

    async function refreshTable() {
        const response = await nui('refreshTable');
        if (response && response.ok) renderTable(response);
        return response;
    }

    function destroyGame() {
        cancelAnimationFrame(frame);
        if (game && game.destroy) game.destroy();
        game = null;
        completing = false;
        visible(gameMessage, false);
        visible(craftGame, false);
    }

    async function resolveCraft() {
        if (completing) return;
        completing = true;
        const elapsed = (performance.now() - gameStartedAt) / 1000;
        const remaining = Math.max(0, minimumDuration - elapsed);
        if (remaining > 0) {
            gameMessage.textContent = `Contrôle final… ${Math.ceil(remaining)} s`;
            visible(gameMessage, true);
            await new Promise(resolve => setTimeout(resolve, remaining * 1000 + 150));
        }
        let response = await nui('completeCraft');
        if (response && response.code === 'too_fast') {
            await new Promise(resolve => setTimeout(resolve, 1200));
            response = await nui('completeCraft');
        }
        if (response && response.ok) {
            gameMessage.textContent = 'SNS Pistol terminé';
            visible(gameMessage, true);
            setTimeout(async () => { destroyGame(); await refreshTable(); visible(workbench, true); }, 900);
        } else if (response && response.pending) {
            gameMessage.textContent = 'Arme terminée — inventaire plein';
            visible(gameMessage, true);
            setTimeout(async () => { destroyGame(); await refreshTable(); visible(workbench, true); }, 1100);
        } else {
            completing = false;
            gameMessage.textContent = 'Validation refusée';
            visible(gameMessage, true);
        }
    }

    function startGame(response) {
        visible(workbench, false);
        visible(craftGame, true);
        visible(gameMessage, false);
        gameStartedAt = performance.now();
        minimumDuration = Number(response.minimumDuration) || 28;
        const host = {
            stage(index, title, objective) {
                stageIndex.textContent = `ÉTAPE ${index} / 3`;
                stageTitle.textContent = title;
                stageObjective.textContent = objective;
            },
            progress(value, label) {
                const amount = Math.max(0, Math.min(100, Number(value) || 0));
                progress.style.width = `${amount}%`;
                progressLabel.textContent = label || `${Math.round(amount)}%`;
            },
            success: resolveCraft
        };
        game = new window.CraftArmForge(canvas, host);
        const loop = time => {
            if (!game) return;
            game.update(time / 1000);
            game.render();
            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
    }

    document.querySelector('#close-workbench').addEventListener('click', () => nui('close'));
    document.querySelector('#cancel-game').addEventListener('click', async () => {
        if (completing) return;
        await nui('cancelCraft');
        destroyGame();
        visible(workbench, false);
    });

    unlockButton.addEventListener('click', async () => {
        if (!tableData || unlockButton.disabled) return;
        unlockButton.disabled = true;
        unlockButton.textContent = 'Lecture…';
        const response = await nui('unlockRecipe', { recipeId: tableData.recipe.id });
        if (response && response.ok) tableData.recipe = response.recipe;
        await refreshTable();
    });

    craftButton.addEventListener('click', async () => {
        if (!tableData || craftButton.disabled) return;
        craftButton.disabled = true;
        craftButton.textContent = 'Préparation…';
        const response = await nui('startCraft', { recipeId: tableData.recipe.id });
        if (response && response.ok) startGame(response);
        else await refreshTable();
    });

    claimButton.addEventListener('click', async () => {
        claimButton.disabled = true;
        const response = await nui('claimCraft');
        claimButton.disabled = false;
        if (response && response.ok) await refreshTable();
    });

    window.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || completing) return;
        if (!craftGame.classList.contains('hidden')) {
            nui('cancelCraft');
            destroyGame();
        } else if (!workbench.classList.contains('hidden')) {
            nui('close');
        }
    });

    window.addEventListener('message', event => {
        const message = event.data || {};
        if (message.action === 'openWorkbench') openWorkbench(message.data);
        if (message.action === 'closeAll') { destroyGame(); visible(workbench, false); }
    });

    if (!window.invokeNative) {
        const preview = new URLSearchParams(location.search).get('preview');
        const example = {
            ok: true, tableId: 1, label: 'Établi clandestin', pending: false,
            recipe: { id: 'sns_pistol', schemaItem: 'schémassnspistol', learned: preview !== 'locked', hasSchema: true, ingredients: [
                { item: 'ferraille', label: 'Ferraille', count: 10, owned: 14, enough: true },
                { item: 'matérielmilitaire', label: 'Matériel militaire', count: 5, owned: 7, enough: true },
                { item: 'poudreàcanon', label: 'Poudre à canon', count: 10, owned: 12, enough: true }
            ]}
        };
        if (preview === 'workbench' || preview === 'locked') openWorkbench(example);
        if (preview === 'game') { tableData = example; startGame({ minimumDuration: 1 }); }
    }
})();
