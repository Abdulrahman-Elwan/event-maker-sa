# Event Maker - Download Google Fonts locally and remove Google Fonts runtime requests.
# Run this script from the event-maker-site project root.
$ErrorActionPreference = "Stop"

$projectRoot = (Get-Location).Path
$layoutPath = Join-Path $projectRoot "app\[locale]\layout.tsx"
$globalsPath = Join-Path $projectRoot "app\globals.css"
$loaderPath = Join-Path $projectRoot "components\layout\GoogleFontsLoader.tsx"
$fontCssPath = Join-Path $projectRoot "app\fonts\fonts.css"
$fontOutputDir = Join-Path $projectRoot "public\fonts"

if (!(Test-Path -LiteralPath $layoutPath)) { throw "لم أجد app\[locale]\layout.tsx. شغّل السكريبت من جذر event-maker-site." }
if (!(Test-Path $globalsPath)) { throw "لم أجد app\globals.css." }

# Fonts selectable in the admin panel schema.
$arabicFonts = @(
    "Cairo", "Tajawal", "Almarai", "IBM Plex Sans Arabic", "Noto Sans Arabic",
    "Noto Kufi Arabic", "Noto Naskh Arabic", "Readex Pro", "Alexandria", "Changa",
    "Lemonada", "El Messiri", "Amiri", "Lateef", "Reem Kufi", "Mada",
    "Markazi Text", "Scheherazade New", "Aref Ruqaa", "Harmattan", "Katibeh",
    "Rakkas", "Baloo Bhaijaan 2", "Lalezar", "Mirza", "Jomhuria", "Noto Sans"
)
$englishFonts = @(
    "Roboto", "Open Sans", "Montserrat", "Poppins", "Lato", "Inter", "Nunito",
    "Nunito Sans", "Raleway", "Ubuntu", "Oswald", "Playfair Display",
    "Merriweather", "Lora", "PT Sans", "PT Serif", "Source Sans 3",
    "Source Serif 4", "DM Sans", "DM Serif Display", "Manrope", "Work Sans",
    "Fira Sans", "Barlow", "Libre Baskerville", "Cormorant Garamond",
    "Josefin Sans", "Quicksand", "Comfortaa", "Space Grotesk",
    "Plus Jakarta Sans", "Outfit", "Barlow Condensed", "Arial", "Helvetica",
    "Georgia", "Verdana", "Tahoma", "Trebuchet MS", "Times New Roman",
    "Courier New"
)

# These are supplied by the operating system/browser and do not need WOFF2 downloads.
$systemFonts = @(
    "Arial", "Helvetica", "Georgia", "Verdana", "Tahoma",
    "Trebuchet MS", "Times New Roman", "Courier New"
)

$families = @($arabicFonts + $englishFonts | Select-Object -Unique)
$downloadFamilies = @($families | Where-Object { $_ -notin $systemFonts })

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
New-Item -ItemType Directory -Force -Path $fontOutputDir | Out-Null
New-Item -ItemType Directory -Force -Path (Split-Path $fontCssPath) | Out-Null

$fontFaces = New-Object 'System.Collections.Generic.List[string]'
$missingFonts = New-Object 'System.Collections.Generic.List[string]'
$downloadedFiles = 0
$familyIndex = 0

# A modern browser user-agent makes Google Fonts return WOFF2 sources.
$userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"

foreach ($family in $downloadFamilies) {
    $familyIndex++
    Write-Host "[$familyIndex/$($downloadFamilies.Count)] تجهيز: $family" -ForegroundColor Cyan

    $encodedFamily = [Uri]::EscapeDataString($family)
    $cssText = $null

    # Prefer variable font files; then try common static weights; finally regular 400.
    $weightQueries = @(
        "wght@100..900",
        "wght@400;700",
        "wght@400"
    )

    foreach ($weightQuery in $weightQueries) {
        $requestUrl = "https://fonts.googleapis.com/css2?family=$encodedFamily`:$weightQuery&display=swap"
        try {
            $response = Invoke-WebRequest -Uri $requestUrl -Headers @{ "User-Agent" = $userAgent } -UseBasicParsing -TimeoutSec 45
            if ($response.StatusCode -eq 200 -and $response.Content -match "@font-face") {
                $cssText = $response.Content
                break
            }
        }
        catch {
            # Try the next supported weight pattern.
        }
    }

    if (!$cssText) {
        [void]$missingFonts.Add($family)
        Write-Warning "تعذر الحصول على CSS للخط: $family"
        continue
    }

    $blocks = [regex]::Matches($cssText, '(?s)@font-face\s*\{.*?\}')
    $familyFaces = 0

    foreach ($match in $blocks) {
        $block = $match.Value
        $urlMatch = [regex]::Match($block, 'url\((?<url>https://[^)]+)\)')

        if (!$urlMatch.Success) { continue }

        $remoteUrl = $urlMatch.Groups["url"].Value.Trim("'").Trim('"')
        if ($remoteUrl -notmatch '\.woff2(?:\?|$)') { continue }

        $safeName = ($family -replace '[^A-Za-z0-9]+', '-').Trim('-').ToLowerInvariant()
        $fileName = "$safeName-$familyIndex-$familyFaces.woff2"
        $localPath = Join-Path $fontOutputDir $fileName

        try {
            Invoke-WebRequest -Uri $remoteUrl -OutFile $localPath -Headers @{ "User-Agent" = $userAgent } -UseBasicParsing -TimeoutSec 60
            if (!(Test-Path $localPath) -or (Get-Item $localPath).Length -lt 1000) {
                throw "ملف الخط الذي تم تنزيله غير صالح أو صغير جدًا."
            }
        }
        catch {
            if (Test-Path $localPath) { Remove-Item $localPath -Force }
            Write-Warning "فشل تنزيل ملف فرعي للخط $family : $remoteUrl"
            continue
        }

        # Replace the remote Google URL with a same-origin public URL.
        $block = $block.Replace($remoteUrl, "/fonts/$fileName")
        if ($block -notmatch 'font-display\s*:') {
            $block = [regex]::Replace($block, '\s*\}$', "`n  font-display: swap;`n}")
        }

        [void]$fontFaces.Add($block)
        $familyFaces++
        $downloadedFiles++
    }

    if ($familyFaces -eq 0) {
        [void]$missingFonts.Add($family)
        Write-Warning "لم يتم العثور على ملفات WOFF2 صالحة للخط: $family"
    }
    else {
        Write-Host "  تم تجهيز $familyFaces ملف/ملفات فرعية." -ForegroundColor Green
    }
}

if ($missingFonts.Count -gt 0) {
    Write-Host "`nالخطوط التي لم تكتمل:" -ForegroundColor Yellow
    $missingFonts | ForEach-Object { Write-Host " - $_" -ForegroundColor Yellow }
    throw "توقف السكريبت قبل تعديل layout.tsx وglobals.css حتى لا يتم نشر إعداد ناقص. راجع اتصال الإنترنت أو أسماء الخطوط."
}

if ($fontFaces.Count -eq 0) {
    throw "لم يتم إنشاء أي تعريفات @font-face."
}

$generatedCss = @"
/* Generated locally from the Google Fonts CSS API.
   Files are served by Event Maker from /public/fonts.
   Do not edit manually; rerun setup-local-fonts.ps1 to regenerate. */

$($fontFaces -join "`r`n`r`n")
"@

# Create backups before changing project files.
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
Copy-Item $globalsPath "$globalsPath.bak-$stamp"
Copy-Item -LiteralPath $layoutPath -Destination "$layoutPath.bak-$stamp"

Set-Content -Path $fontCssPath -Value $generatedCss -Encoding UTF8

# Import the generated local @font-face registry before Tailwind.
$globalsText = Get-Content -Path $globalsPath -Raw
if ($globalsText -notmatch '@import\s+["'']\./fonts/fonts\.css["'']') {
    $tailwindImport = '@import "tailwindcss";'
    if (($globalsText | Select-String -Pattern ([regex]::Escape($tailwindImport)) -AllMatches).Matches.Count -ne 1) {
        throw 'لم أستطع تحديد سطر @import "tailwindcss"; بشكل وحيد في globals.css.'
    }
    $globalsText = $globalsText.Replace(
        $tailwindImport,
        "@import `"./fonts/fonts.css`";`r`n$tailwindImport"
    )
    Set-Content -Path $globalsPath -Value $globalsText -Encoding UTF8
}

# Remove the Google Fonts helper, its URL variable, and its three <link> elements.
$layoutText = Get-Content -LiteralPath $layoutPath -Raw

$requiredPatterns = @(
    @{
        Name = "دالة getGoogleFontsUrl"
        Pattern = '(?ms)^function\s+getGoogleFontsUrl\s*\([^)]*\)\s*\{.*?^\}\s*\r?\n?'
    },
    @{
        Name = "متغير googleFontsUrl"
        Pattern = '(?m)^\s*const\s+googleFontsUrl\s*=\s*getGoogleFontsUrl\(theme\.arabicFont,\s*theme\.englishFont\);\s*\r?\n'
    },
    @{
        Name = "رابط preconnect إلى fonts.googleapis.com"
        Pattern = '(?m)^\s*<link\b[^>]*href=["'']https://fonts\.googleapis\.com[^>]*\/>\s*\r?\n'
    },
    @{
        Name = "رابط preconnect إلى fonts.gstatic.com"
        Pattern = '(?m)^\s*<link\b[^>]*href=["'']https://fonts\.gstatic\.com[^>]*\/>\s*\r?\n'
    },
    @{
        Name = "stylesheet الخاص بـ Google Fonts"
        Pattern = '(?m)^\s*<link\b[^>]*href=\{googleFontsUrl\}[^>]*\/>\s*\r?\n'
    }
)

foreach ($item in $requiredPatterns) {
    $count = [regex]::Matches($layoutText, $item.Pattern).Count
    if ($count -ne 1) {
        throw "لم أجد $($item.Name) مرة واحدة بالضبط في layout.tsx (عدد النتائج: $count). لم أعدل layout.tsx؛ أرسل الملف كاملًا لنضبط التعديل يدويًا."
    }
    $layoutText = [regex]::Replace($layoutText, $item.Pattern, "", 1)
}

Set-Content -LiteralPath $layoutPath -Value $layoutText -Encoding UTF8

# Remove the old client loader only if no other source file imports/references it.
if (Test-Path $loaderPath) {
    $sourceRoots = @("app", "components", "lib", "types") | Where-Object { Test-Path (Join-Path $projectRoot $_) }
    $references = @(
        foreach ($root in $sourceRoots) {
            Get-ChildItem (Join-Path $projectRoot $root) -Recurse -File -Include *.js,*.jsx,*.ts,*.tsx |
                Where-Object { $_.FullName -ne $loaderPath } |
                Select-String -Pattern 'GoogleFontsLoader'
        }
    )
    if ($references.Count -eq 0) {
        Remove-Item $loaderPath -Force
        Write-Host "تم حذف GoogleFontsLoader.tsx لأنه لم يعد مستخدمًا." -ForegroundColor Green
    }
    else {
        Write-Warning "يوجد استخدام آخر لـ GoogleFontsLoader؛ تركت الملف دون حذف."
    }
}

Write-Host ""
Write-Host "اكتمل تجهيز الخطوط محليًا." -ForegroundColor Green
Write-Host "Families requested: $($downloadFamilies.Count)"
Write-Host "WOFF2 files downloaded: $downloadedFiles"
Write-Host "CSS faces generated: $($fontFaces.Count)"
Write-Host "CSS registry: app/fonts/fonts.css"
Write-Host "Font files: public/fonts/"
Write-Host "Backups: globals.css.bak-$stamp and layout.tsx.bak-$stamp"
Write-Host ""
Write-Host "ملاحظة: تم الحفاظ على --theme-font-ar و--theme-font-en؛ اختيار الخط من Firebase سيظل كما هو." -ForegroundColor Cyan

