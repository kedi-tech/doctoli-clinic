---
name: Clinic Console
colors:
  surface: '#f9f9ff'
  surface-dim: '#d3daef'
  surface-bright: '#f9f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f1f3ff'
  surface-container: '#e9edff'
  surface-container-high: '#e1e8fd'
  surface-container-highest: '#dce2f7'
  on-surface: '#141b2b'
  on-surface-variant: '#434656'
  inverse-surface: '#293040'
  inverse-on-surface: '#edf0ff'
  outline: '#737688'
  outline-variant: '#c3c5d9'
  surface-tint: '#004dea'
  primary: '#0041c8'
  on-primary: '#ffffff'
  primary-container: '#0055ff'
  on-primary-container: '#e3e6ff'
  inverse-primary: '#b6c4ff'
  secondary: '#5c5f60'
  on-secondary: '#ffffff'
  secondary-container: '#e1e3e4'
  on-secondary-container: '#626566'
  tertiary: '#972500'
  on-tertiary: '#ffffff'
  tertiary-container: '#c13301'
  on-tertiary-container: '#ffe1d9'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dce1ff'
  primary-fixed-dim: '#b6c4ff'
  on-primary-fixed: '#001551'
  on-primary-fixed-variant: '#0039b3'
  secondary-fixed: '#e1e3e4'
  secondary-fixed-dim: '#c5c7c8'
  on-secondary-fixed: '#191c1d'
  on-secondary-fixed-variant: '#454748'
  tertiary-fixed: '#ffdbd1'
  tertiary-fixed-dim: '#ffb5a0'
  on-tertiary-fixed: '#3b0900'
  on-tertiary-fixed-variant: '#872100'
  background: '#f9f9ff'
  on-background: '#141b2b'
  surface-variant: '#dce2f7'
typography:
  display-lg:
    fontFamily: Inter
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  title-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.01em
  label-xs:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 4px
  container-margin: 24px
  gutter: 16px
  stack-xs: 4px
  stack-sm: 8px
  stack-md: 16px
  stack-lg: 24px
---

## Brand & Style

Le système de design est conçu pour une interface de gestion médicale de haute performance, alliant la rigueur clinique à l'efficacité des outils SaaS modernes. L'esthétique repose sur un **Minimalisme Fonctionnel**, privilégiant la clarté de l'information sur l'ornement.

La personnalité de la marque est définie par trois piliers :
- **Précision :** Une densité d'information optimisée pour les professionnels de santé, inspirée par la clarté structurelle de Linear.
- **Sérénité :** Une interface aérée et chromatiquement équilibrée pour réduire la fatigue cognitive lors de longues sessions d'utilisation.
- **Confiance :** Une exécution visuelle impeccable qui évoque la fiabilité et la sécurité des données médicales.

L'interface utilise des surfaces nettes, une typographie chirurgicale et une hiérarchie visuelle stricte pour guider l'utilisateur vers les actions critiques.

## Colors

La palette est ancrée dans le bleu médical traditionnel, optimisé pour l'accessibilité numérique.

- **Primaire (#0055ff) :** Utilisé pour les actions principales, l'état actif et les éléments de marque. C'est le repère visuel de confiance.
- **Secondaire (#f9fafb) :** Appliqué aux arrière-plans des conteneurs et aux zones de travail pour créer une séparation douce sans utiliser de bordures lourdes.
- **Neutres :** Une gamme de gris allant du blanc pur au charbon profond (#111827) pour le texte, assurant un contraste maximal (normes WCAG AAA pour le corps de texte).
- **Sémantiques :** Le vert (Succès), l'orange (Urgence/Alerte) et le rouge (Erreur/Urgence vitale) sont réservés exclusivement aux messages d'état et aux indicateurs cliniques.

## Typography

Le système utilise **Inter** pour sa lisibilité exceptionnelle, particulièrement dans les contextes de données denses et de formulaires médicaux.

- **Hiérarchie :** Les titres utilisent un poids semi-bold (600) avec un espacement de caractères légèrement négatif pour une apparence plus compacte et professionnelle.
- **Lisibilité :** Le corps de texte standard est fixé à 14px pour optimiser la densité d'affichage sur les tableaux de bord tout en restant parfaitement lisible.
- **Micro-données :** Les labels de 11px et 12px sont utilisés pour les métadonnées et les en-têtes de colonnes, souvent en majuscules ou avec un poids moyen pour maintenir la structure sans encombrer l'espace visuel.

## Layout & Spacing

Le système adopte une **grille fluide** basée sur une unité modulaire de 4px, favorisant une haute densité d'information indispensable à la pratique clinique.

- **Structure :** Un panneau de navigation latéral fixe de 240px, suivi d'une zone de contenu dynamique.
- **Tableaux de bord :** Utilisation de marges de 24px pour les conteneurs principaux, avec des gouttières de 16px entre les cartes de données.
- **Adaptabilité :** Sur tablette, les marges se réduisent à 16px. Sur mobile, le contenu passe en colonne unique avec une navigation par onglets inférieurs ou menu "hamburger".
- **Alignement :** Tous les éléments doivent s'aligner sur la grille de base pour garantir une cohérence visuelle stricte, reflétant l'ordre et la précision du milieu médical.

## Elevation & Depth

La profondeur est gérée par des **couches tonales** et des ombres extrêmement subtiles, évitant toute surcharge visuelle.

- **Niveau 0 (Fond) :** Gris très clair (#f9fafb) pour la page entière.
- **Niveau 1 (Surfaces) :** Blanc pur (#ffffff) pour les cartes, les tableaux et les formulaires. Une bordure fine de 1px (#e5e7eb) délimite ces zones.
- **Niveau 2 (Élévation active) :** Une ombre diffuse (Y: 2px, Blur: 4px, Opacity: 0.05) appliquée uniquement lors du survol ou pour les éléments flottants (menus contextuels).
- **Interactivité :** Les éléments cliquables utilisent un changement de couleur de fond ou une bordure plus marquée au survol, plutôt qu'une élévation physique prononcée.

## Shapes

Le langage des formes est sobre et structuré.

- **Rayon de courbure :** Le réglage "Soft" (0.25rem / 4px) est la norme pour les boutons, les champs de saisie et les petits composants.
- **Conteneurs :** Les cartes et les grandes sections utilisent le niveau "rounded-lg" (8px) pour adoucir l'interface sans perdre son caractère institutionnel.
- **Avatars & Badges :** Les avatars sont circulaires, tandis que les badges d'état (chips) utilisent un rayon complet (pill-shaped) pour se distinguer des boutons d'action.

## Components

Les composants suivent les patterns de `shadcn/ui`, adaptés aux besoins spécifiques de la santé :

- **Boutons :** Le bouton primaire est bleu plein (#0055ff). Les boutons secondaires utilisent une bordure grise fine avec un texte charbon. L'état "loading" est obligatoire pour les actions asynchrones (ex: enregistrement d'ordonnance).
- **Champs de saisie :** Bordure grise par défaut, passant au bleu primaire lors du focus. Les messages d'erreur s'affichent immédiatement sous le champ en 12px rouge.
- **Tableaux de données :** Haute densité, lignes de 40px de hauteur, en-têtes grisés, triable et filtrable. Utilisation de polices à espacement tabulaire pour les chiffres (poids, doses, dates).
- **Fiches Patients (Cards) :** En-têtes clairs avec informations critiques (NOM, Prénom, Date de Naissance, Allergies) mises en évidence par des badges de couleur.
- **Indicateurs d'État :** Utilisation systématique d'une icône en complément de la couleur pour l'accessibilité (ex: coche pour succès, triangle pour alerte).
- **Modales :** Centrées, avec un overlay semi-transparent (fond de 40%), privilégiant les actions destructrices (ex: annuler RDV) avec un bouton de style "ghost" ou rouge.