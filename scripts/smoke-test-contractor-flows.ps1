$ErrorActionPreference = 'Stop'
$base = 'http://localhost:3000/api'
$stamp = Get-Date -Format 'yyyyMMddHHmmss'

function To-JsonBody($obj) {
  $obj | ConvertTo-Json -Depth 10 -Compress
}

$results = [System.Collections.Generic.List[string]]::new()

try {
  $settings = Invoke-RestMethod -Uri "$base/settings" -Method Get
  if (-not $settings.facility.roomProfiles -or $settings.facility.roomProfiles.Count -lt 1) {
    throw 'Settings did not return any roomProfiles.'
  }

  $originalCapacity = [int]$settings.facility.roomProfiles[0].capacityPackets
  $updatedCapacity = $originalCapacity + 1
  $settings.facility.roomProfiles[0].capacityPackets = $updatedCapacity
  $settings.facility.roomCount = [int]$settings.facility.roomCount
  $settings.facility.packetWeightKg = [double]$settings.facility.packetWeightKg
  $settings.billing.rentPerPacket = [double]$settings.billing.rentPerPacket
  $settings.billing.loadingCharge = [double]$settings.billing.loadingCharge
  $settings.billing.unloadingCharge = [double]$settings.billing.unloadingCharge
  $settings.billing.gstRate = [double]$settings.billing.gstRate
  $settings.billing.lateFee = [double]$settings.billing.lateFee

  $savedSettings = Invoke-RestMethod -Uri "$base/settings" -Method Put -ContentType 'application/json' -Body (To-JsonBody @{ facility = $settings.facility; billing = $settings.billing })
  if ([int]$savedSettings.facility.roomProfiles[0].capacityPackets -ne $updatedCapacity) {
    throw 'Settings room capacity update did not persist.'
  }
  $results.Add("Settings room capacity updated: $originalCapacity -> $updatedCapacity") | Out-Null

  $contractorPayload = @{
    name = "Smoke Contractor $stamp"
    contactPerson = 'Smoke Test'
    phone = '9876543210'
    email = ''
    altPhone = ''
    gstNumber = ''
    panNumber = ''
    city = 'Kanpur'
    district = 'Kanpur Nagar'
    state = 'Uttar Pradesh'
    pinCode = '208001'
    address = 'Smoke test contractor'
    vendorType = 'Service Provider'
    vendorSubtype = 'Contractor'
    contractorService = 'Mixed Labour'
    serviceChargePerPacket = 7.5
    primaryCommodity = ''
    creditLimit = 0
    paymentTerms = ''
    notes = 'Created by smoke test'
    banks = @()
  }
  $contractor = Invoke-RestMethod -Uri "$base/vendors" -Method Post -ContentType 'application/json' -Body (To-JsonBody $contractorPayload)
  if ($contractor.vendorSubtype -ne 'Contractor') {
    throw 'Contractor vendor creation did not persist vendorSubtype.'
  }
  if ($contractor.contractorService -ne 'Mixed Labour') {
    throw 'Contractor vendor creation did not persist contractorService.'
  }
  if ([double]$contractor.serviceChargePerPacket -ne 7.5) {
    throw 'Contractor vendor creation did not persist serviceChargePerPacket.'
  }
  $results.Add("Contractor vendor created: $($contractor.name) [$($contractor.id)]") | Out-Null

  $farmers = Invoke-RestMethod -Uri "$base/farmers" -Method Get
  $rooms = Invoke-RestMethod -Uri "$base/rooms" -Method Get
  $room = $rooms | Where-Object { ([int]$_.capacityPackets - [int]$_.currentPackets) -ge 4 } | Select-Object -First 1
  if (-not $room) {
    throw 'No room with at least 4 available packets was found.'
  }
  $farmer = $farmers | Select-Object -First 1
  if (-not $farmer) {
    throw 'No farmer found for smoke test.'
  }

  $amadPayload = @{
    amadDate = (Get-Date).ToString('yyyy-MM-dd')
    farmerId = $farmer.id
    roomId = $room.id
    rackId = $null
    commodity = 'Potato'
    kism = 'Smoke Test'
    source = 'Farmer'
    grading = 'A Grade'
    packets = 4
    weightQtl = 2
    bardanaType = 'Jute'
    vehicleNumber = 'UP80SMOKE1'
    loadingContractorId = $contractor.id
    goodsCondition = 'Good'
    remarkEnglish = 'Smoke test amad'
    remarkHindi = ''
  }
  $amad = Invoke-RestMethod -Uri "$base/amad" -Method Post -ContentType 'application/json' -Body (To-JsonBody $amadPayload)
  if ($amad.loadingContractorId -ne $contractor.id) {
    throw 'Amad did not save loadingContractorId.'
  }
  if ([double]$amad.loadingChargeAmount -ne 30) {
    throw "Amad did not use the contractor per-packet charge. Expected 30, got $($amad.loadingChargeAmount)."
  }
  $results.Add("Amad created: $($amad.amadNumber) with loading charge $($amad.loadingChargeAmount)") | Out-Null

  $nikasiPayload = @{
    nikasiDate = (Get-Date).ToString('yyyy-MM-dd')
    lotId = $amad.id
    farmerId = $farmer.id
    vendorId = $null
    dispatchType = 'Farmer Withdrawal'
    dispatchTo = 'Farmer'
    unloadingContractorId = $contractor.id
    packetsDispatched = 2
    weightQtl = 1
    vehicleNumber = 'UP80SMOKE2'
    driverName = 'Smoke Driver'
    remarkEnglish = 'Smoke test nikasi'
    remarkHindi = ''
  }
  $nikasi = Invoke-RestMethod -Uri "$base/nikasi" -Method Post -ContentType 'application/json' -Body (To-JsonBody $nikasiPayload)
  if ($nikasi.unloadingContractorId -ne $contractor.id) {
    throw 'Nikasi did not save unloadingContractorId.'
  }
  if ([double]$nikasi.unloadingChargeAmount -ne 15) {
    throw "Nikasi did not use the contractor per-packet charge. Expected 15, got $($nikasi.unloadingChargeAmount)."
  }
  $results.Add("Nikasi created: $($nikasi.nikasiNumber) with unloading charge $($nikasi.unloadingChargeAmount)") | Out-Null

  $settings.facility.roomProfiles[0].capacityPackets = $originalCapacity
  $restoredSettings = Invoke-RestMethod -Uri "$base/settings" -Method Put -ContentType 'application/json' -Body (To-JsonBody @{ facility = $settings.facility; billing = $settings.billing })
  if ([int]$restoredSettings.facility.roomProfiles[0].capacityPackets -ne $originalCapacity) {
    throw 'Failed to restore original room capacity after smoke test.'
  }
  $results.Add("Settings room capacity restored: $updatedCapacity -> $originalCapacity") | Out-Null

  $results | ForEach-Object { Write-Output $_ }
}
catch {
  Write-Error $_
  exit 1
}
