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

class IncrementalVariantTest(unittest.TestCase):
    def test_reuse_only_same_verified_original_and_bounded_variants(self):
        # Test the actual metadata validator without installing the image encoder.
        import ast
        source=Path(__file__).with_name("catalogue-thumbnails.py").read_text()
        function=next(n for n in ast.parse(source).body if isinstance(n,ast.FunctionDef) and n.name=="reusable_variants")
        namespace={}
        exec(compile(ast.Module(body=[function],type_ignores=[]),"catalogue-thumbnails.py","exec"),namespace)
        reusable=namespace["reusable_variants"]
        row={"path":"images/a.webp","sha256":"a"*64,"bytes":99,"key":"catalogue/sha256/"+"a"*64+".webp"}
        thumb={"sha256":"b"*64,"bytes":100,"key":"catalogue/thumb-v1/"+"b"*64+".webp"}
        detail={"sha256":"c"*64,"bytes":1000,"key":"catalogue/thumb-v1/"+"c"*64+".webp"}
        previous={row["path"]:{**row,"thumbnail":thumb,"detail":detail}}
        self.assertEqual(reusable(previous,[row]),{row["sha256"]:{**thumb,"detail":detail}})
        self.assertEqual(reusable(previous,[{**row,"sha256":"d"*64}]),{})
        self.assertEqual(reusable(previous,[{**row,"bytes":100}]),{})
        self.assertEqual(reusable({row["path"]:{**row,"thumbnail":thumb,"detail":{**detail,"bytes":184321}}},[row]),{})
        self.assertEqual(reusable({row["path"]:{**row,"thumbnail":{**thumb,"key":"private/user"},"detail":detail}},[row]),{})
        self.assertEqual(reusable({row["path"]:{**row,"thumbnail":thumb}},[row]),{})

class StudioReleaseTest(unittest.TestCase):
    def test_editor_payload_keeps_exact_measured_mapping(self):
        studio_spec=importlib.util.spec_from_file_location("studio",Path(__file__).with_name("publish-recipe-batch.py"))
        studio=importlib.util.module_from_spec(studio_spec)
        studio_spec.loader.exec_module(studio)
        draft={"name":"Test dal","nameHi":"दाल","diet":"vegetarian","categories":["Main"],"regions":["North Indian"],"pantry":["dal","ghee?"],"required":["dal"],"amounts":["1 cup dal","1 tsp ghee (optional)"],"amountsHi":["1 कप दाल","1 चम्मच घी (वैकल्पिक)"],"steps":["Cook","Serve"],"stepsHi":["पकाएं","परोसें"],"releaseMeta":{"course":"Main","region":"Everyday","groups":["Dal"],"prep":5,"cook":20,"soak":0,"serves":2,"amountIds":[["dal"],["ghee"]],"source":"test source","review":"tested-source: test"}}
        recipe=studio.admin_recipe({"recipe":draft})
        self.assertEqual([i["id"] for i in recipe["ingredients"]],["dal","ghee"])
        self.assertEqual([i["optional"] for i in recipe["ingredients"]],[False,True])
        draft["required"].append("ghee")
        with self.assertRaises(ValueError):studio.admin_recipe({"recipe":draft})

if __name__=="__main__":
    unittest.main()
