<#
  Test complet de l'API HelloFresh Courses — sans aucune extension à installer.

  Utilisation (depuis le dossier du projet) :
    powershell -ExecutionPolicy Bypass -File .\api\test-api.ps1 -Base "https://courses.ton-domaine.fr/api"

  La clé API est demandée au lancement (saisie masquée), elle n'est écrite nulle part.
  Le script crée une recette de test puis la supprime à la fin.
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$Base
)

$ErrorActionPreference = 'Stop'
$Base = $Base.TrimEnd('/')
$script:ok = 0
$script:ko = 0

function Afficher($reussi, $message) {
    if ($reussi) { $script:ok++; Write-Host "[OK]     $message" -ForegroundColor Green }
    else         { $script:ko++; Write-Host "[ERREUR] $message" -ForegroundColor Red }
}

# Appel de l'API : renvoie @{ Code = 200; Data = <objet> }
function Api($methode, $route, $corps = $null, $avecCle = $true) {
    $params = @{
        Method      = $methode
        Uri         = "$Base$route"
        Headers     = @{}
        ErrorAction = 'Stop'
    }
    if ($avecCle) { $params.Headers['X-API-Key'] = $script:cle }
    if ($null -ne $corps) {
        $json = $corps | ConvertTo-Json -Depth 5
        # Envoi en UTF-8 explicite, sinon les accents sont abîmés sous Windows PowerShell 5.1
        $params.Body        = [System.Text.Encoding]::UTF8.GetBytes($json)
        $params.ContentType = 'application/json; charset=utf-8'
    }
    try {
        $data = Invoke-RestMethod @params
        return @{ Code = 200; Data = $data }
    } catch {
        $code = 0
        if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
        return @{ Code = $code; Data = $_.ErrorDetails.Message; Erreur = $_.Exception.Message }
    }
}

$saisie = Read-Host "Colle ta clé API" -AsSecureString
$script:cle = [Runtime.InteropServices.Marshal]::PtrToStringBSTR(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($saisie))

Write-Host ""
Write-Host "Test de $Base" -ForegroundColor Cyan
Write-Host ""

# 1. Sans clé → doit être refusé
$r = Api 'GET' '/rayons' $null $false
Afficher ($r.Code -eq 401) "Requête sans clé refusée (code reçu : $($r.Code))"
if ($r.Code -eq 0) {
    Write-Host "         Serveur injoignable : $($r.Erreur)" -ForegroundColor Yellow
    Write-Host "         Vérifie l'URL, le sous-domaine et le certificat SSL." -ForegroundColor Yellow
    exit 1
}
if ($r.Code -eq 404) {
    Write-Host "         404 : le fichier api/.htaccess est probablement absent du serveur." -ForegroundColor Yellow
    exit 1
}

# 2. Rayons
$r = Api 'GET' '/rayons'
if ($r.Code -eq 401) {
    Afficher $false "Clé API refusée : vérifie la clé saisie et celle de config.php"
    exit 1
}
if ($r.Code -ne 200) {
    Afficher $false "Lecture des rayons (code $($r.Code)) : $($r.Data)"
    Write-Host "         « Erreur serveur » = souvent les accès MySQL de config.php." -ForegroundColor Yellow
    exit 1
}
$nbRayons = @($r.Data).Count
Afficher ($nbRayons -gt 0) "Lecture des rayons : $nbRayons rayons trouvés"

# 3. Création d'une recette de test
$recette = @{
    titre             = 'TEST — Poulet crémeux au paprika'
    sous_titre        = 'recette de test, supprimée automatiquement'
    etiquettes        = @('Famille', 'Rapide')
    temps_cuisine_min = 15; temps_cuisine_max = 20
    personnes_fiche   = 2
    ingredients       = @(
        @{ nom = 'Filet de poulet'; quantite_2 = 240; unite = 'g' }
        @{ nom = 'Oignon';          quantite_2 = 1;   unite = 'pièce' }
        @{ nom = "Huile d'olive";   quantite_2 = 1.5; unite = 'cs'; placard = $true }
    )
    etapes            = @(
        @{ titre = 'Préparer'; instructions = "Ciselez l'oignon.`nCoupez le poulet." }
        @{ titre = 'Cuire';    instructions = 'Faites revenir 8 min.' }
    )
}
$r = Api 'POST' '/recettes' $recette
$id = $r.Data.id
Afficher ($r.Code -eq 200 -and $id) "Création d'une recette (id $id)"
if (-not $id) { Write-Host "         Réponse : $($r.Data)" -ForegroundColor Yellow; exit 1 }

# 4. Accents conservés
$r = Api 'GET' "/recettes/$id"
$oignon = $r.Data.ingredients | Where-Object { $_.nom -eq 'Oignon' }
Afficher ($r.Data.titre -like '*crémeux*') "Accents conservés : $($r.Data.titre)"

# 5. Quantités numériques et étapes
Afficher ($oignon.quantite_2 -eq 1) "Quantité pour 2 personnes : oignon = $($oignon.quantite_2) $($oignon.unite)"
Afficher (@($r.Data.etapes).Count -eq 2) "Étapes enregistrées : $(@($r.Data.etapes).Count)"

# 6. Recherche par ingrédient
$r = Api 'GET' '/recettes?q=paprika'
$trouve = @($r.Data | Where-Object { $_.id -eq $id }).Count -eq 1
Afficher $trouve "Recherche « paprika » : recette trouvée"

# 7. Favori
$r = Api 'PATCH' "/recettes/$id" @{ favori = $true }
Afficher ($r.Data.favori -eq 1) "Mise en favori"

# 8. Ingrédients à classer
$r = Api 'GET' '/ingredients?sans_rayon=1'
Afficher ($r.Code -eq 200) "Ingrédients sans rayon : $(@($r.Data).Count) à classer"

# 9. Validation des erreurs
$r = Api 'POST' '/recettes' @{ personnes_fiche = 7 }
Afficher ($r.Code -eq 422) "Données invalides refusées (code $($r.Code))"

# 10. Suppression de la recette de test
$r = Api 'DELETE' "/recettes/$id"
Afficher ($r.Data.deleted -eq $id) "Suppression de la recette de test"

Write-Host ""
if ($script:ko -eq 0) {
    Write-Host "Tout est bon : $($script:ok) tests réussis." -ForegroundColor Green
} else {
    Write-Host "$($script:ko) test(s) en échec sur $($script:ok + $script:ko)." -ForegroundColor Red
}
