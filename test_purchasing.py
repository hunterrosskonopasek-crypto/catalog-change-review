"""Offline report checks with the fictional supplier files."""
import base64
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import unittest

import case_codes

DIR = Path(__file__).resolve().parent / 'examples' / 'case-codes'


class Purchasing(unittest.TestCase):
    def setUp(self):
        self.page = (DIR / 'purchasing.html').read_text(encoding='utf-8')
        self.script, = re.findall(r'<script>(.*?)</script>', self.page, re.S)

    def test_local_resources(self):
        for tag in ('style', 'script'):
            source = self.page.split('</head>', 1)[0] if tag == 'style' else self.page
            body, = re.findall('<'+tag+'>(.*?)</'+tag+'>', source, re.S)
            digest = base64.b64encode(hashlib.sha256(body.encode()).digest()).decode()
            self.assertIn(tag + "-src 'sha256-" + digest + "'", self.page)
        self.assertIn("default-src 'none'", self.page)
        self.assertNotRegex(self.page, r'https?://|<form\b|<a\s|<script\s|<link\s|fetch\(|XMLHttpRequest|sendBeacon|localStorage')

    @unittest.skipUnless(shutil.which('node'), 'Node is only needed for the browser parity test')
    def test_corrections_and_report(self):
        original = DIR / 'incoming.csv'
        for name in ('corrected.csv', 'unexpected-change.csv'):
            second = DIR / name
            request = json.dumps([f.read_text(encoding='utf-8') for f in (original, second)])
            # Use a local reader inside an isolated JavaScript context.
            js = """const vm = require('node:vm');
const env={module:{exports:null}};
vm.createContext(env);
vm.runInContext(%s.split("(function () {")[0],env);
env.module.exports={};
env.require=()=>({parseCatalog:env.parseCatalog,gtinIssue:env.gtinIssue});
vm.runInContext(%s.slice(%s.indexOf("(function () {")),env);
const {compare,report}=env.module.exports;
const data=compare(...%s);
const result=report(data,{original:'1'.repeat(64),corrected:'2'.repeat(64)},false);
console.log(JSON.stringify([data,result]));""" % ((json.dumps(self.script),)*3 + (request,))
            out = subprocess.run(['node','-'],input=js.encode(),capture_output=True,check=True)
            result, report = json.loads(out.stdout)
            self.assertEqual(result, case_codes.review(original, second))
            self.assertNotRegex(report, r'Clip-|2901000000|\.csv|https?:|href=|src=|<script|<form')
            self.assertIn('Revision', report)
