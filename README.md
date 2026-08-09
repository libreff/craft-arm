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

Chaque table possède une mémoire indépendante sauvegardée dans `tables.json`. Si l'hébergeur monte les ressources en lecture seule, le script bascule automatiquement sur la persistance KVP native de FiveM : le placement et la mémoire des schémas restent alors fonctionnels après un redémarrage. Lorsqu'un joueur insère le schéma `schémassnspistol`, la recette SNS Pistol devient définitivement accessible à tous les joueurs utilisant cette table.

Recette par défaut :

- 10 `ferraille`
- 5 `matérielmilitaire`
- 10 `poudreàcanon`
- Récompense : 1 `WEAPON_SNSPISTOL`

Le mini-jeu comprend la fonte de la ferraille, le moulage du canon et du chargeur, le refroidissement, la préparation de la crosse et l'assemblage final. Les paiements en matériaux, distances, schémas, durées et récompenses sont contrôlés côté serveur.

## Créateur

Le créateur permet de placer un nombre illimité de tables par raycast, choisir leur prop et leur nom, les supprimer, puis configurer tous les identifiants d'items. Les flèches règlent la rotation, `E` confirme et Retour arrière annule.
