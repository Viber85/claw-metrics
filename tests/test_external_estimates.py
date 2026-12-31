"""Honest fixed-FG estimates, history and per-game policy; no fabricated pacing."""
import asyncio
import json
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from claw_advanced import (estimate_external_framegen, estimate_policy,
                           external_estimate_factor, EstimatedFpsHistory)
import framegen_setup
import main

MAKO = {"provider":"mako","label":"MAKO FG","status":"active","estimate_mode":"fixed","estimate_multiplier":2}
LSFG = {"provider":"lsfg-vk","label":"LSFG-VK","status":"detected"}

def sample(counter="60", internal="FG --", at=100.0, identity="123-1"):
    return {"source":123,"identity":identity,"at":at,
            "readings":{"fps.value":counter,"fps.game":"GAME --","fps.generated":internal,"fps.output":"OUT 60"},
            "graphs":{"graph":[16.7],"graph.game":[],"graph.generated":[],"graph.output":[16.7]}}

class ExternalEstimates(unittest.TestCase):
    def test_default_off_and_strict_policy(self):
        s=sample()
        self.assertIs(estimate_external_framegen(s,[MAKO],None),s)
        self.assertEqual(estimate_policy({"basis":"wrong","multiplier":True}),{"basis":"off","multiplier":2})

    def test_mako_fixed_estimates_both_counter_bases(self):
        s=sample()
        e=estimate_external_framegen(s,[MAKO],{"basis":"game","multiplier":8})
        self.assertEqual(e["readings"],{"fps.value":"60","fps.game":"GAME 60","fps.generated":"FG ~60","fps.output":"OUT ~120"})
        self.assertEqual(e["external_estimate"]["multiplier"],2)
        self.assertEqual(e["graphs"]["graph.generated"],[])
        self.assertEqual(e["graphs"]["graph"],[16.7])
        self.assertEqual(s["readings"]["fps.generated"],"FG --")
        e=estimate_external_framegen(sample("121"),[MAKO],{"basis":"output","multiplier":2})
        self.assertEqual(e["readings"]["fps.game"],"GAME ~60")
        self.assertEqual(e["readings"]["fps.generated"],"FG ~61")
        self.assertEqual(e["readings"]["fps.output"],"OUT 121")

    def test_lsfg_manual_and_detected_nominal_factor(self):
        p={"basis":"game","multiplier":3}
        e=estimate_external_framegen(sample("50"),[LSFG],p)
        self.assertEqual(e["readings"]["fps.generated"],"FG ~100")
        e=estimate_external_framegen(sample("50"),[{**LSFG,"estimate_mode":"fixed","estimate_multiplier":4}],p)
        self.assertEqual(e["readings"]["fps.generated"],"FG ~150")
        disabled={**LSFG,"estimate_mode":"disabled","estimate_multiplier":1}
        s=sample();self.assertIs(estimate_external_framegen(s,[disabled],p),s)

    def test_unknown_adaptive_inactive_multi_and_real_priority(self):
        p={"basis":"game","multiplier":2}
        for source in ({**MAKO,"status":"inactive"},{**MAKO,"status":"detected"},
                       {**MAKO,"estimate_mode":"adaptive"},{**MAKO,"estimate_mode":"partitioned"},
                       {**MAKO,"estimate_multiplier":None}):
            s=sample();self.assertIs(estimate_external_framegen(s,[source],p),s)
        s=sample();self.assertIs(estimate_external_framegen(s,[MAKO,LSFG],p),s)
        self.assertIs(estimate_external_framegen(s,[LSFG],{**p,"provider":"mako"}),s)
        s=sample(internal="FG 55");self.assertIs(estimate_external_framegen(s,[MAKO],p),s)
        s=sample();s["graphs"]["graph.generated"]=[17]
        self.assertIs(estimate_external_framegen(s,[MAKO],p),s)
        for counter in ("--","nan","0","99999","60 FPS"):
            s=sample(counter);self.assertIs(estimate_external_framegen(s,[MAKO],p),s)

    def test_history_is_rate_samples_only_and_clears(self):
        policy={"basis":"game","multiplier":2}
        h=EstimatedFpsHistory()
        def step(counter,at,app="123",identity="123-1",p=policy):
            data=estimate_external_framegen(sample(counter,at=at,identity=identity),[MAKO],p)
            return h.update(app,data)
        self.assertEqual(step("60",100)["graphs"]["graph.estimated_fg"],[60])
        self.assertEqual(step("60",100)["graphs"]["graph.estimated_fg"],[60]) # duplicate native packet
        self.assertEqual(step("62",100.25)["graphs"]["graph.estimated_fg"],[60,62])
        for i in range(130): out=step("63",100.5+.25*i)
        self.assertEqual(len(out["graphs"]["graph.estimated_fg"]),120)
        self.assertNotIn("graph.estimated_fg",h.update("123",sample()))
        self.assertEqual(step("55",134)["graphs"]["graph.estimated_fg"],[55])
        self.assertEqual(step("56",140)["graphs"]["graph.estimated_fg"],[56]) # gap
        self.assertEqual(step("57",140.25,app="124")["graphs"]["graph.estimated_fg"],[57])
        self.assertEqual(step("58",140.5,app="124",identity="123-2")["graphs"]["graph.estimated_fg"],[58])
        self.assertEqual(step("58",140.75,app="124",identity="123-2",p={"basis":"output","multiplier":2})["graphs"]["graph.estimated_fg"],[29])

    def test_lsfg_explicit_profile_resolution(self):
        with tempfile.TemporaryDirectory() as d:
            home=Path(d);conf=home/".config/lsfg-vk/conf.toml";conf.parent.mkdir(parents=True)
            conf.write_text('version=1\n[[game]]\nexe="decky-lsfg-vk"\nmultiplier=3\n')
            self.assertEqual(framegen_setup.lsfg_nominal_factor(home,{b"LSFG_PROCESS":b"decky-lsfg-vk"}),3)
            self.assertIsNone(framegen_setup.lsfg_nominal_factor(home,{b"LSFG_PROCESS":b"other"}))
            conf.write_text(conf.read_text()+'[[game]]\nexe="decky-lsfg-vk"\nmultiplier=4\n')
            self.assertIsNone(framegen_setup.lsfg_nominal_factor(home,{b"LSFG_PROCESS":b"decky-lsfg-vk"}))
            conf.write_text('version=2\n[[profile]]\nname="My profile"\nmultiplier=4\n')
            self.assertEqual(framegen_setup.lsfg_nominal_factor(home,{b"LSFGVK_PROFILE":b"My profile"}),4)
            self.assertEqual(framegen_setup.lsfg_nominal_factor(home,{b"LSFGVK_ENV":b"1",b"LSFGVK_MULTIPLIER":b"3",b"LSFGVK_PROFILE":b"My profile"}),3)
            self.assertEqual(framegen_setup.lsfg_nominal_factor(home,{b"LSFG_LEGACY":b"1"}),2)
            self.assertIsNone(framegen_setup.lsfg_nominal_factor(home,{b"LSFG_LEGACY":b"1",b"LSFG_MULTIPLIER":b"bad"}))

    def test_per_game_persistence_and_real_backend_snapshot(self):
        with tempfile.TemporaryDirectory() as d,patch.object(main,"BASE",Path(d)):
            p=main.Plugin();p._framegen_result={"appid":"123","state":"unavailable"}
            p._external_fg_game="123";p._external_fg_sources=[MAKO];p._external_fg_checked=time.monotonic()
            async def test():
                self.assertEqual((await p.get_current_framegen_result())["estimate_policy"]["basis"],"off")
                await p.set_external_fg_estimate("124","game",2)
                self.assertFalse((main.BASE/"external-fg-estimates.json").exists())
                result=await p.set_external_fg_estimate("123","output",2)
                self.assertEqual(result["estimate_policy"]["basis"],"output")
                copy=main.Plugin()
                self.assertEqual(copy._external_estimate_policies()["123"],{"basis":"output","multiplier":2,"provider":"mako"})
                # Exercise the actual Advanced RPC without a network socket fixture.
                p._current_settings={"renderer_mode":"advanced","enabled":True,"modular_enabled":True}
                class FakeReceiver:
                    def sample(self,appid):return sample("120",at=time.time())
                p._advanced_receiver=FakeReceiver()
                result=await p.get_advanced_snapshot("123")
                self.assertEqual(result["sample"]["readings"]["fps.generated"],"FG ~60")
                self.assertEqual(result["sample"]["graphs"]["graph.estimated_fg"],[60])
                p._external_fg_checked=time.monotonic()-100
                result=await p.get_advanced_snapshot("123")
                self.assertNotIn("graph.estimated_fg",result["sample"]["graphs"])
                await p.set_external_fg_estimate("123","off",2)
                self.assertEqual(json.loads((main.BASE/"external-fg-estimates.json").read_text()),{})
            asyncio.run(test())

if __name__=="__main__":unittest.main()
