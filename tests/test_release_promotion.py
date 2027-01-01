"""The publish job must consume the exact successful tested candidate, not rebuild."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import textwrap
import unittest
import zipfile

ROOT=Path(__file__).resolve().parents[1]
SHA='1234567890abcdef1234567890abcdef12345678'
RUN='12345'
VERSION=json.loads((ROOT/'package.json').read_text())['version']
ARCHIVE=f'BetterOverlay-v{VERSION}'
WORKFLOW=(ROOT/'.github/workflows/layout-experiment.yml').read_text()

@unittest.skipUnless(shutil.which('bash') and shutil.which('jq'),'promotion shell requires Bash and jq')
class CandidatePromotion(unittest.TestCase):
    def run_candidate(self, *, candidate_branch='test/preflight-'+VERSION.replace('.','').zfill(4), candidate_sha=SHA,
                      conclusion='success', manifest_sha=SHA, manifest_run=RUN, version=VERSION, tamper=False, legacy_tamper=False, brand_name='BetterOverlay', legacy_name='Claw Metrics'):
        section=WORKFLOW.split('      - name: Download the exact successful tested candidate\n',1)[1]
        code=textwrap.dedent(section.split('        run: |\n',1)[1].split('      - name:',1)[0])
        with tempfile.TemporaryDirectory() as td:
            root=Path(td); artifacts=root/'artifact';artifacts.mkdir();work=root/'work';work.mkdir();bin=root/'bin';bin.mkdir()
            archive=artifacts/(ARCHIVE+'.zip')
            with zipfile.ZipFile(archive,'w') as package:
                package.writestr('ClawMetrics/package.json',json.dumps({'version':version}))
                package.writestr('ClawMetrics/plugin.json',json.dumps({'name':brand_name}))
            legacy=artifacts/f'ClawMetrics-v{VERSION}.zip'
            with zipfile.ZipFile(legacy,'w') as package:
                package.writestr('ClawMetrics/package.json',json.dumps({'version':version}))
                package.writestr('ClawMetrics/plugin.json',json.dumps({'name':legacy_name}))
            digest=hashlib.sha256(archive.read_bytes()).hexdigest()
            legacy_digest=hashlib.sha256(legacy.read_bytes()).hexdigest()
            (artifacts/(ARCHIVE+'.sha256')).write_text(f'{digest}  {archive.name}\n{legacy_digest}  {legacy.name}\n')
            if tamper:archive.write_bytes(archive.read_bytes()+b'changed')
            if legacy_tamper:legacy.write_bytes(legacy.read_bytes()+b'changed')
            (artifacts/'candidate-sha.txt').write_text(manifest_sha+'\n');(artifacts/'candidate-run.txt').write_text(manifest_run+'\n')
            (root/'runs.json').write_text(json.dumps({'workflow_runs':[{'id':int(RUN),'head_branch':candidate_branch,'head_sha':candidate_sha,'conclusion':conclusion,'event':'push'}]}))
            gh=bin/'gh';gh.write_text('''#!/bin/sh
set -eu
if [ "$1" = api ]; then
  cat "$MOCK_RUNS"
elif [ "$1" = run ] && [ "$2" = download ]; then
  test "$3" = 12345
  touch "$MOCK_REQUESTED"
  cp "$MOCK_ARTIFACTS"/* .
else
  exit 91
fi
''');gh.chmod(0o755)
            env=dict(os.environ,PATH=str(bin)+':'+os.environ['PATH'],GITHUB_SHA=SHA,GITHUB_REPOSITORY='Viber85/claw-metrics',MOCK_RUNS=str(root/'runs.json'),MOCK_ARTIFACTS=str(artifacts),MOCK_REQUESTED=str(root/'requested'))
            result=subprocess.run(['bash','-e','-o','pipefail','-c',code],cwd=work,env=env,capture_output=True,text=True)
            return result.returncode,(root/'requested').exists(),result.stdout+result.stderr
    def test_exact_green_candidate_passes(self):
        status,requested,output=self.run_candidate();self.assertEqual(status,0,output);self.assertTrue(requested)
    def test_failed_or_wrong_commit_never_downloaded(self):
        for kwargs in ({'candidate_branch':'test/editor-046'},{'candidate_sha':'deadbeef'},{'conclusion':'failure'}):
            with self.subTest(kwargs=kwargs):
                status,requested,_=self.run_candidate(**kwargs);self.assertNotEqual(status,0);self.assertFalse(requested)
    def test_wrong_identity_or_digest_or_version_rejected(self):
        for kwargs in ({'manifest_sha':'deadbeef'},{'manifest_run':'999'},{'tamper':True},{'legacy_tamper':True},{'version':'0.0.0'},{'brand_name':'Claw Metrics'},{'legacy_name':'BetterOverlay'}):
            with self.subTest(kwargs=kwargs):
                status,requested,_=self.run_candidate(**kwargs);self.assertNotEqual(status,0);self.assertTrue(requested)

if __name__=='__main__':unittest.main()
