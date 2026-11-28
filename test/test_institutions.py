from pathlib import Path
import importlib.util
import unittest

spec = importlib.util.spec_from_file_location('institutions', Path(__file__).resolve().parent.parent / 'scripts' / 'institutions.py')
institutions = importlib.util.module_from_spec(spec)
spec.loader.exec_module(institutions)

DATE = '2026-11-28T10:00:00Z'
SOURCE = {'id':'test', 'institution':'Institution de test', 'url':'https://example.org/feed',
          'symbols':['BTC'], 'category':'institutional', 'publisherClaims':True}


def feed(claim, url='https://example.org/claim', creator='<author>Analyste Exemple</author>'):
    return f'<rss><channel><item><title>Perspectives</title>{creator}<link>{url}</link><pubDate>2026-11-27</pubDate><description>{claim}</description></item></channel></rss>'.encode()


class InstitutionsTests(unittest.TestCase):
    def test_first_person_explicit_claim(self):
        claim = 'Our base-case Bitcoin price target for year-end 2030 is $250,000.'
        rows = institutions.parse_feed(feed(claim), SOURCE, DATE)
        target = rows[0]['verifiedTarget']
        self.assertEqual(target['targetDate'], '2030-12-31')
        self.assertEqual(target['price'], 250_000)
        self.assertEqual(target['scenario'], 'central')
        self.assertEqual(target['verification'], 'verified')

    def test_ambiguous_mention_not_promoted(self):
        claim = 'Their base-case Bitcoin price target for year-end 2030 is $250,000.'
        row = institutions.parse_feed(feed(claim), SOURCE, DATE)[0]
        self.assertEqual(row['status'], 'review')
        self.assertNotIn('verifiedTarget', row)

    def test_exact_claim_needs_author(self):
        claim = 'Our base-case Bitcoin price target for year-end 2030 is $250,000.'
        row = institutions.parse_feed(feed(claim, creator=''), SOURCE, DATE)[0]
        self.assertEqual(row['status'], 'review')

    def test_conflicting_prices_not_extracted(self):
        claim = 'Our base-case Bitcoin price target for year-end 2030 is $250,000 or $270,000.'
        row = institutions.parse_feed(feed(claim), SOURCE, DATE)[0]
        self.assertNotIn('candidate', row)

    def test_conflicting_hosts_and_entities_rejected(self):
        self.assertEqual(institutions.parse_feed(feed('Bitcoin', 'https://other.example/claim'), SOURCE, DATE), [])
        with self.assertRaises(ValueError):
            institutions.parse_feed(b'<!DOCTYPE rss><rss/>', SOURCE, DATE)

    def test_date_and_currency(self):
        result = institutions.extract_candidate('Our base-case Bitcoin price target for year-end 2030 is eur 12 thousand.', ['BTC'], '2026-11-27')
        self.assertEqual((result['currency'], result['price']), ('EUR', 12_000))
        self.assertIsNone(institutions.extract_candidate('Bitcoin price target for year-end 2022 is $12k.', ['BTC'], '2026-11-27'))


if __name__ == '__main__':
    unittest.main()
