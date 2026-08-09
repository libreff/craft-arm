# Craft Arm

Table de fabrication d'armes persistante pour FiveM/ESX, créée par La Quica.

## Dépendances

- `es_extended`
- `ox_lib`
- `ox_target`
- `acn_inventory`

## Installation

1. Placez le dossier `craft_arm` dans les ressources du serveur.
2. Vérifiez les identifiants d'items dans `Config.Defaults` ou modifiez-les depuis le créateur.
3. Ajoutez `ensure craft_arm` dans `server.cfg`.
4. Utilisez `/craftarmcreator` avec un groupe ESX autorisé.

## Fonctionnement

Chaque table possède une mémoire indépendante sauvegardée dans `tables.json`. Si l'hébergeur monte les ressources en lecture seule, le script bascule automatiquement sur la persistance KVP native de FiveM : le placement et la mémoire des schémas restent alors fonctionnels après un redémarrage. Lorsqu'un joueur insère le schéma `schémassnspistol`, les recettes SNS Pistol et `.45 ACP` deviennent définitivement accessibles à tous les joueurs utilisant cette table.

Recette par défaut :

- 10 `ferraille`
- 5 `matérielmilitaire`
- 10 `poudreàcanon`
- Récompense : 1 `WEAPON_SNSPISTOL`

Recette `.45 ACP` :

- 4 `matérielmilitaire`
- 12 `poudreàcanon`
- Récompense : 12 `ammo-45` — deux chargeurs standards

Le catalogue met à jour dynamiquement le plan technique affiché selon la recette sélectionnée, avec un véritable dessin industriel monochrome pour les `.45 ACP`. Le mini-jeu de l'arme comprend le chargement manuel d'un creuset 3D, son déplacement dans une forge au charbon, la chauffe, l'extraction, la coulée animée dans les silhouettes exactes des pièces, le refroidissement, la préparation de la crosse et l'assemblage final avec serrage des vis. Le mini-jeu des munitions gère séparément la fonte du laiton, six moules de douilles et leur remplissage manuel avec un pochon de poudre. Les matières utilisent des textures réalistes et les matériaux, distances, schémas, durées et récompenses restent contrôlés côté serveur.

## Créateur

Le créateur permet de placer un nombre illimité de tables par raycast, choisir leur prop et leur nom, les supprimer, puis configurer les identifiants des trois matériaux. Les identifiants du schéma, du SNS Pistol et des `.45 ACP` appartiennent au catalogue et ne sont volontairement pas exposés dans le Creator. Les flèches règlent la rotation, `E` confirme et Retour arrière annule.
