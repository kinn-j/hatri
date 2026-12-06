import importlib.util
import unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location("release",Path(__file__).with_name("prepare-catalogue-release.py"))
release=importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

class ReleaseTest(unittest.TestCase):
    def test_dedup_delta_and_unapproved_images(self):
        url="https://huggingface.co/datasets/ionicam/ingredient-atlas/resolve/main/images/salt.webp"
        data={"recipes":[{"name":"A","image":"images/a.webp"}],"ingredients":[{"id":"salt","image":url},{"id":"water","image":url}],"pantryGroups":[]}
        snap="a"*64
        manifest={"snapshot":snap,"recipes":1,"ingredients":2}
        audit={"snapshot":snap,"packageIntegrity":True,"findingCounts":{"external_image":2}}
        normalized={"snapshot":snap,"sqliteVerified":True,"counts":{"catalog_v_recipes":1,"catalog_v_ingredients":2}}
        old={"recipes":[{"name":"B"}],"ingredients":[{"id":"salt","image":"old"}]}
        result=release.plan(data,manifest,audit,normalized,old)
        self.assertEqual(result["distinctExternalImages"],1)
        self.assertEqual(result["externalReferences"],2)
        self.assertEqual(result["comparison"]["recipes"]["added"],["A"])
        self.assertEqual(result["comparison"]["recipes"]["removed"],["B"])
        self.assertEqual(result["comparison"]["ingredients"]["changed"],["salt"])
        self.assertTrue(result["assets"][0]["originEligible"])
        self.assertFalse(result["assets"][0]["approvedForCopy"])
        self.assertFalse(result["activationReady"])
        data["ingredients"][0]["image"]="https://huggingface.co.evil.test/a"
        self.assertFalse(all(a["originEligible"] for a in release.plan(data,manifest,audit,normalized)["assets"]))
        with self.assertRaises(ValueError):
            release.plan(data,manifest,{**audit,"snapshot":"b"*64},normalized)
        data["ingredients"][1]["id"]="salt"
        with self.assertRaises(ValueError):
            release.plan(data,manifest,audit,normalized)

if __name__=="__main__":
    unittest.main()
