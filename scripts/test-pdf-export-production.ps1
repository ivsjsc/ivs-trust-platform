# IVS Trust Platform - QR PDF Export Production Test Script
# Run this script with your actual Firebase ID Token and real batch IDs

$ErrorActionPreference = "Stop"

# Configuration
$BASE_URL = "https://api.acfmart.vn"
$FIREBASE_ID_TOKEN = "YOUR_FIREBASE_ID_TOKEN_HERE"  # ← Replace with actual token
$ACTIVE_SELLER_BATCH_ID = "YOUR_ACTIVE_BATCH_ID_HERE"  # ← Replace with real batch ID from ACTIVE seller
$INACTIVE_SELLER_BATCH_ID = "YOUR_INACTIVE_BATCH_ID_HERE"  # ← Replace with batch ID from non-ACTIVE seller
$OTHER_SELLER_BATCH_ID = "YOUR_OTHER_SELLER_BATCH_ID_HERE"  # ← Replace with batch ID from different seller

$headers = @{
    "Authorization" = "Bearer $FIREBASE_ID_TOKEN"
    "Content-Type" = "application/json"
    "Accept" = "application/pdf"
}

Write-Host "=== IVS Trust Platform - QR PDF Export Production Tests ===" -ForegroundColor Cyan

# Test 1: Health Check
Write-Host "`n[Test 1] Health Check" -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "$BASE_URL/health" -Method GET -UseBasicParsing
    if ($response.StatusCode -eq 200) {
        Write-Host "✅ PASS: Health check returned 200" -ForegroundColor Green
    } else {
        Write-Host "❌ FAIL: Health check returned $($response.StatusCode)" -ForegroundColor Red
    }
} catch {
    Write-Host "❌ FAIL: Health check failed - $($_.Exception.Message)" -ForegroundColor Red
}

# Test 2: PDF Export - ACTIVE Seller (Case 1)
Write-Host "`n[Test 2] PDF Export - ACTIVE Seller (Expected: HTTP 200, PDF file)" -ForegroundColor Yellow
try {
    $tempFile = [System.IO.Path]::GetTempFileName() + ".pdf"
    
    $response = Invoke-WebRequest -Uri "$BASE_URL/v1/sellers/me/qr-batches/$ACTIVE_SELLER_BATCH_ID/print-jobs" `
        -Method POST `
        -Headers $headers `
        -Body '{"preset":"A4"}' `
        -OutFile $tempFile `
        -UseBasicParsing
    
    Write-Host "HTTP Status: $($response.StatusCode)" -ForegroundColor White
    Write-Host "Content-Type: $($response.Headers['Content-Type'])" -ForegroundColor White
    
    # Verify HTTP 200
    if ($response.StatusCode -ne 200) {
        Write-Host "❌ FAIL: Expected HTTP 200, got $($response.StatusCode)" -ForegroundColor Red
    } else {
        Write-Host "✅ PASS: HTTP 200" -ForegroundColor Green
    }
    
    # Verify Content-Type
    $contentType = $response.Headers['Content-Type']
    if ($contentType -notmatch 'application/pdf') {
        Write-Host "❌ FAIL: Expected Content-Type application/pdf, got $contentType" -ForegroundColor Red
    } else {
        Write-Host "✅ PASS: Content-Type is application/pdf" -ForegroundColor Green
    }
    
    # Verify PDF header
    $pdfBytes = [System.IO.File]::ReadAllBytes($tempFile)
    $pdfHeader = [System.Text.Encoding]::ASCII.GetString($pdfBytes[0..4])
    
    if ($pdfHeader -eq '%PDF-') {
        Write-Host "✅ PASS: PDF header is valid (%PDF-)" -ForegroundColor Green
        Write-Host "   PDF Size: $($pdfBytes.Length) bytes ($([math]::Round($pdfBytes.Length / 1024, 2)) KB)" -ForegroundColor White
    } else {
        Write-Host "❌ FAIL: Invalid PDF header: $pdfHeader" -ForegroundColor Red
    }
    
    # Cleanup
    Remove-Item $tempFile -ErrorAction SilentlyContinue
    
    Write-Host "`n⚠️  MANUAL CHECK REQUIRED:" -ForegroundColor Yellow
    Write-Host "   - Open the downloaded PDF and scan a QR code" -ForegroundColor White
    Write-Host "   - Verify QR scans to: https://qr.acfmart.vn/verify/{publicCode}" -ForegroundColor White
    
} catch {
    Write-Host "❌ FAIL: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $errorBody = $reader.ReadToEnd()
        Write-Host "   Error Response: $errorBody" -ForegroundColor Red
    }
}

# Test 3: PDF Export - Non-ACTIVE Seller (Case 2)
Write-Host "`n[Test 3] PDF Export - Non-ACTIVE Seller (Expected: HTTP 403)" -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "$BASE_URL/v1/sellers/me/qr-batches/$INACTIVE_SELLER_BATCH_ID/print-jobs" `
        -Method POST `
        -Headers $headers `
        -Body '{"preset":"A4"}' `
        -UseBasicParsing
    
    Write-Host "❌ FAIL: Expected HTTP 403, got $($response.StatusCode)" -ForegroundColor Red
} catch {
    if ($_.Exception.Response -and $_.Exception.Response.StatusCode -eq 403) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $errorBody = $reader.ReadToEnd()
        
        if ($errorBody -match "Gian hàng chưa đủ điều kiện xuất file in tem QR") {
            Write-Host "✅ PASS: HTTP 403 with correct error message" -ForegroundColor Green
            Write-Host "   Message: $errorBody" -ForegroundColor White
        } else {
            Write-Host "⚠️  PARTIAL: HTTP 403 but unexpected error message: $errorBody" -ForegroundColor Yellow
        }
    } else {
        Write-Host "❌ FAIL: Expected HTTP 403, got different error: $($_.Exception.Message)" -ForegroundColor Red
    }
}

# Test 4: PDF Export - Cross-Seller Batch (Case 3)
Write-Host "`n[Test 4] PDF Export - Cross-Seller Batch (Expected: HTTP 403)" -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "$BASE_URL/v1/sellers/me/qr-batches/$OTHER_SELLER_BATCH_ID/print-jobs" `
        -Method POST `
        -Headers $headers `
        -Body '{"preset":"A4"}' `
        -UseBasicParsing
    
    Write-Host "❌ FAIL: Expected HTTP 403, got $($response.StatusCode)" -ForegroundColor Red
} catch {
    if ($_.Exception.Response -and $_.Exception.Response.StatusCode -eq 403) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $errorBody = $reader.ReadToEnd()
        
        if ($errorBody -match "Bạn không có quyền xuất file in cho batch QR này") {
            Write-Host "✅ PASS: HTTP 403 with correct error message" -ForegroundColor Green
            Write-Host "   Message: $errorBody" -ForegroundColor White
        } else {
            Write-Host "⚠️  PARTIAL: HTTP 403 but unexpected error message: $errorBody" -ForegroundColor Yellow
        }
    } else {
        Write-Host "❌ FAIL: Expected HTTP 403, got different error: $($_.Exception.Message)" -ForegroundColor Red
    }
}

Write-Host "`n=== Test Summary ===" -ForegroundColor Cyan
Write-Host "Please review the results above and verify:" -ForegroundColor Yellow
Write-Host "1. ✅ Health check: HTTP 200" -ForegroundColor White
Write-Host "2. ✅ ACTIVE seller PDF export: HTTP 200, Content-Type application/pdf, valid %PDF- header" -ForegroundColor White
Write-Host "3. ✅ Non-ACTIVE seller: HTTP 403 with Vietnamese error message" -ForegroundColor White
Write-Host "4. ✅ Cross-seller batch: HTTP 403 with Vietnamese error message" -ForegroundColor White
Write-Host "5. ⚠️  MANUAL: QR code in PDF scans to https://qr.acfmart.vn/verify/{publicCode}" -ForegroundColor Yellow
