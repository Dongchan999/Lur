// Heart 2 of the chimera: fuzzaldrin 2.1.0, the fuzzy matcher of GitHub's Atom editor
// (atom/fuzzaldrin, archived with the Atom organization on 2022-12-15). Copied from the npm
// package fuzzaldrin@2.1.0 (lib/filter.js, compiled from CoffeeScript), MIT, Copyright (c) 2009-2011
// Joshaven Potter and (c) 2013 GitHub Inc.; the license text is in ../../licenses/.
// Unchanged.
// Source: https://registry.npmjs.org/fuzzaldrin/-/fuzzaldrin-2.1.0.tgz
//   (npm integrity sha512-zgllBYwfHR5P3CncJiGbGVPpa3iFYW1yuPaIv8DiTVRrcg5/6uETNL5zvIoKflG1aifXVUZTlIroDehw4WygGA==;
//   the package records no git commit). Ledger: ORIGINS.md.
(function() {
  var pluckCandidates, scorer, sortCandidates;

  scorer = require('./scorer');

  pluckCandidates = function(a) {
    return a.candidate;
  };

  sortCandidates = function(a, b) {
    return b.score - a.score;
  };

  module.exports = function(candidates, query, queryHasSlashes, _arg) {
    var candidate, key, maxResults, score, scoredCandidates, string, _i, _len, _ref;
    _ref = _arg != null ? _arg : {}, key = _ref.key, maxResults = _ref.maxResults;
    if (query) {
      scoredCandidates = [];
      for (_i = 0, _len = candidates.length; _i < _len; _i++) {
        candidate = candidates[_i];
        string = key != null ? candidate[key] : candidate;
        if (!string) {
          continue;
        }
        score = scorer.score(string, query, queryHasSlashes);
        if (!queryHasSlashes) {
          score = scorer.basenameScore(string, query, score);
        }
        if (score > 0) {
          scoredCandidates.push({
            candidate: candidate,
            score: score
          });
        }
      }
      scoredCandidates.sort(sortCandidates);
      candidates = scoredCandidates.map(pluckCandidates);
    }
    if (maxResults != null) {
      candidates = candidates.slice(0, maxResults);
    }
    return candidates;
  };

}).call(this);
