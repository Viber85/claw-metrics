import os
import socket
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch
from claw_advanced import Receiver, parse_packet
import main

def packet(at=None):
    return ("CLAWADV1\nidentity\t123-987654321\nat\t"+str(int((time.time() if at is None else at)*1000))+
            "\nfps.value\t59\ngpu.temp\t62°C\ngraph\t16.2,17.1,18.0\ngraph.generated\t20.0,22.0\n").encode()

class AdvancedRenderer(unittest.TestCase):
    def test_native_default_and_advanced_requires_modular(self):
        self.assertEqual(main.normalize({})["renderer_mode"],"native")
        self.assertEqual(main.normalize({"renderer_mode":"advanced"})["renderer_mode"],"native")
        doc=main.normalize({"modular_layout":__import__("json").loads(Path("assets/modular/horizontal.json").read_text()),"modular_enabled":True,"renderer_mode":"advanced"})
        self.assertEqual(doc["renderer_mode"],"advanced")
        with tempfile.TemporaryDirectory() as d,patch.object(main,"BASE",Path(d)):
            main.publish_modular(doc)
            self.assertEqual((Path(d)/"modular.layout.advanced").read_text(),"1\n")
            main.publish_modular({**doc,"renderer_mode":"native"})
            self.assertEqual((Path(d)/"modular.layout.advanced").read_text(),"0\n")
            self.assertEqual((Path(d)/"modular.layout.lease").read_text(),"0\n")

    def test_wire_validated_and_stale_rejected(self):
        data=parse_packet(packet())
        self.assertEqual(data["readings"]["fps.value"],"59")
        self.assertEqual(data["graphs"]["graph"],[16.2,17.1,18.0])
        self.assertEqual(data["graphs"]["graph.generated"],[20.0,22.0])
        with self.assertRaises(ValueError):parse_packet(packet(time.time()-10))
        with self.assertRaises(ValueError):parse_packet(packet().replace(b"16.2",b"nan"))

    @unittest.skipIf(os.getenv("CLAW_TEST_NO_UNIX_SOCKET")=="1","Cloud sandbox prohibits AF_UNIX; real socket test mandatory in CI")
    def test_live_credential_socket_filters_current_game(self):
        with tempfile.TemporaryDirectory() as d:
            receiver=Receiver(Path(d)/"hud.sock",os.getuid())
            client=socket.socket(socket.AF_UNIX,socket.SOCK_DGRAM)
            try:
                client.sendto(packet(),str(receiver.path))
                with patch("framegen_setup.process_matches",return_value=False):
                    self.assertIsNone(receiver.sample("123"))
                with patch("framegen_setup.process_matches",return_value=True):
                    self.assertEqual(receiver.sample("123")["source"],os.getpid())
            finally:client.close();receiver.close()
            self.assertFalse(receiver.path.exists())
