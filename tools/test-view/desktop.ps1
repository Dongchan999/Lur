$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$form=New-Object Windows.Forms.Form
$form.Text='Lur · 문서 근거 테스트'
$form.Size=New-Object Drawing.Size(880,620)
$form.StartPosition='CenterScreen'
$form.Font=New-Object Drawing.Font('Malgun Gothic',10)
$bar=New-Object Windows.Forms.FlowLayoutPanel
$bar.Dock='Top'
$bar.Height=48
$bar.AutoScroll=$true
function Button($text) {
  $b=New-Object Windows.Forms.Button
  $b.Text=$text
  $b.AutoSize=$true
  $bar.Controls.Add($b)
  return $b
}
$open=Button '파일 열기'
$record=Button '현재 근거 기록'
$check=Button '수정 후 다시 확인'
$tests=Button '전체 테스트'
$record.Enabled=$false
$check.Enabled=$false
$info=New-Object Windows.Forms.Label
$info.Dock='Top'
$info.Height=32
$info.Text='TXT 또는 XLSX를 열면 미리보기가 표시됩니다.'
$query=New-Object Windows.Forms.TextBox
$query.Dock='Top'
$query.Enabled=$false
$output=New-Object Windows.Forms.RichTextBox
$output.Dock='Fill'
$output.ReadOnly=$true
$output.BackColor='White'
$form.Controls.Add($output)
$form.Controls.Add($query)
$form.Controls.Add($info)
$form.Controls.Add($bar)
function Read-Document($payload) {
  $payload.path=$script:file
  $temp=[IO.Path]::GetTempFileName()
  try {
    [IO.File]::WriteAllText($temp,($payload|ConvertTo-Json -Depth 8),[Text.UTF8Encoding]::new($false))
    $response=(& node (Join-Path $PSScriptRoot 'desktop-reader.js') $temp | Out-String | ConvertFrom-Json)
    if ($response.error) { throw $response.error }
    return $response.result
  } finally { [IO.File]::Delete($temp) }
}
function Action([scriptblock]$action) {
  $form.UseWaitCursor=$true
  try { & $action } catch { [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'Lur') }
  finally { $form.UseWaitCursor=$false }
}
function Show-Baseline($rows) {
  $script:baseline=@($rows | Where-Object { $_.address })
  $check.Enabled=$script:baseline.Count -gt 0
  $output.AppendText("`r`n현재 근거`r`n")
  foreach ($row in $rows) { $output.AppendText("$($row.label)   $($row.value)$($row.error)`r`n") }
}
$open.Add_Click({Action {
  $dialog=New-Object Windows.Forms.OpenFileDialog
  $dialog.Filter='지원 문서 (*.xlsx;*.txt)|*.xlsx;*.txt'
  try { if($dialog.ShowDialog() -ne 'OK'){return}; $script:file=$dialog.FileName } finally { $dialog.Dispose() }
  $check.Enabled=$false; $record.Enabled=$false; $query.Enabled=$false; $script:baseline=@()
  $output.Clear()
  $view=Read-Document @{mode='preview'}
  $form.Text='Lur · '+[IO.Path]::GetFileName($script:file)
  $script:sheet=$view.sheet
  if ($null -ne $view.rows) {
    $info.Text='시트 '+$view.sheet+' · 확인할 셀을 쉼표로 구분해 입력하세요.'
    $query.Text=$view.refs -join ', '
    $output.Text="첫 8행 × 6열 미리보기`r`n"
    foreach ($row in $view.rows) { $output.AppendText(($row -join "`t")+"`r`n") }
    Show-Baseline $view.baseline
  } else {
    $info.Text='본문에서 확인할 구절을 입력하세요.'
    $query.Clear(); $output.Text=$view.text
  }
  $record.Enabled=$true; $query.Enabled=$true
}})
$record.Add_Click({Action {
  $request=@{mode='capture';term=$query.Text;sheet=$script:sheet;refs=@($query.Text -split '[,\s]+' | Where-Object {$_})}
  $rows=@(Read-Document $request)
  $output.Clear(); Show-Baseline $rows
  if(!$rows.Count){$output.Text='일치하는 근거가 없습니다.'}
}})
$check.Add_Click({Action {
  $results=@(Read-Document @{mode='check'; addresses=@($script:baseline | ForEach-Object {$_.address})})
  $output.Clear()
  for($i=0;$i -lt $results.Count;$i++){
    $r=$results[$i];$b=$script:baseline[$i]
    $output.AppendText("$($b.label) · $($r.status)`r`n원래 값   $($b.value)`r`n")
    if($r.status -eq 'exact'){ $output.AppendText("현재 값   $($r.text)`r`n") }
    elseif($r.now){ $output.AppendText("현재 셀   $($r.now.value)`r`n") }
    elseif($r.candidates){ foreach($c in $r.candidates){ $output.AppendText("후보   $($c.where)   $($c.text)`r`n") } }
    else { $output.AppendText("$($r.reason)`r`n") }
    $output.AppendText("`r`n")
  }
}})
$tests.Add_Click({Action { $output.Text=(& node (Join-Path $PSScriptRoot '../../test/run.js') 2>&1 | Out-String) }})
[void]$form.ShowDialog()
$form.Dispose()
