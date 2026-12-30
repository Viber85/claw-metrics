import hashlib,json,pathlib,tempfile,unittest
from unittest.mock import patch
import main
from claw_design import export_design,load_design

class SelectedFontTests(unittest.TestCase):
    def test_font_settings_legacy_and_validation(self):
        old=main.normalize({})
        self.assertEqual((old['font_family'],old['font_italic']),('barlow',False))
        for bad in ('../../etc/passwd','invalid',{}):
            self.assertEqual(main.normalize({'font_family':bad,'font_italic':True})['font_family'],'barlow')
        layout=json.loads((pathlib.Path(main.__file__).parent/'assets/modular/horizontal.json').read_text())
        for family in main.FONT_FAMILIES[1:]:
            settings=main.normalize({'modular_layout':layout,'font_family':family,'font_italic':True,'font_weight':'bold',
                                     'style_presets':{'1':{'font_family':family,'font_italic':True}}})
            self.assertEqual((settings['style_presets']['1']['font_family'],settings['style_presets']['1']['font_italic']),(family,True))
            design=load_design(json.dumps(export_design(settings)))
            self.assertEqual((design['appearance']['font_family'],design['appearance']['font_italic']),(family,True))
    def test_actual_selected_pack_and_native_paths(self):
        directory=pathlib.Path(main.__file__).parent/'assets/fonts/selected'
        if not (directory/'manifest.json').exists():self.skipTest('Selected-font assets generated in release job')
        manifest=json.loads((directory/'manifest.json').read_text())
        self.assertEqual(set(manifest['families']),set(main.FONT_FAMILIES[1:]))
        with tempfile.TemporaryDirectory() as folder,patch.object(main,'BASE',pathlib.Path(folder)):
            for family in main.FONT_FAMILIES[1:]:
                entry=manifest['families'][family]
                self.assertIn(b'SIL OPEN FONT LICENSE',(directory/(family+'-OFL.txt')).read_bytes())
                for italic in (False,True):
                    style='italic' if italic else 'normal'
                    settings=main.normalize({'font_family':family,'font_italic':italic,'font_weight':'semibold'})
                    config=main.mango_config(settings,native_spacing=True)
                    faces=entry['faces'][style]
                    for weight,info in faces.items():
                        path=pathlib.Path(folder)/('ClawFont-'+info['file'])
                        self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),info['sha256'])
                        self.assertEqual(path.stat().st_mode & 0o777,0o644)
                        self.assertIn('claw_'+weight+'_font_file='+str(path)+'\n',config)
                        if weight=='semibold':self.assertIn('font_file='+str(path)+'\n',config)
                    path=pathlib.Path(folder)/('ClawFont-'+faces['regular']['file']);path.write_bytes(b'corrupt')
                    repaired=main.selected_font_paths(family,italic)
                    self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),faces['regular']['sha256'])
                    self.assertEqual(repaired['regular'],str(path))
