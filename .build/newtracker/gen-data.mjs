/* gen-data.mjs – extract REAL data from auspol-polling.html and emit the
   dataset asset for index.html (window.AUSPOL).
   Methodology matches the established aggregate (see transform.mjs):
   2PP headline = sample- & recency-weighted, house-effect-adjusted nowcast;
   every monthly estimate (2PP, primaries, synthetic, alt head-to-heads;
   direction on /vic/) = sample-weighted, house-effect-adjusted monthly mean from ONE
   construction (federal national direction is the Bayesian model of §5m), with a house's repeat waves in a window or month deflated
   to the square root of their number; leadership = monthly means of
   published readings, with the opposition slot spliced Ley → Taylor
   (handover 13 Feb 2026).
   Run: node .build/newtracker/gen-data.mjs

   This is the way in. The work is in ../data-step/, one file a topic, and
   they run in the order below: each takes what it needs from the ones
   above it and never from one below. */
import "../data-step/polls.mjs";                 // The dataset as read: jurisdiction, pollster names, the polls and provisional rows, and the calendar and rounding helpers every later step uses
import "../data-step/averages.mjs";              // House effects, and the monthly and trailing averages of the two-party and primary votes, on the poll averages and on the model
import "../data-step/poll-footprints.mjs";       // Each poll against the averages: what it moves, and how far it sits from the polls around it
import "../data-step/leaders.mjs";               // Leader ratings and preferred prime minister: the months, the current readings, each wave's gaps
import "../data-step/direction.mjs";             // National direction this term, on the model, and Ipsos's comparison with the world
import "../data-step/direction-groups.mjs";      // National direction by group on the model
import "../data-step/issue-waves.mjs";           // Each poll's own issues questions, keyed to its row
import "../data-step/direction-history.mjs";     // National direction before this term, pollster by pollster, and by group; trust in government and life satisfaction
import "../data-step/poll-parts.mjs";            // What one poll's row carries beyond its vote: its leader questions, and its change since the pollster's last
import "../data-step/decidedness.mjs";           // Undecided voters, soft votes, and how firm each party's support is
import "../data-step/confidence.mjs";            // Business and consumer confidence
import "../data-step/switching.mjs";             // Where One Nation's voters came from, and the switching model
import "../data-step/group-tables.mjs";          // The vote by group as pollsters print it
import "../data-step/quarterly-rows.mjs";     // Resolve's quarterly releases, as the polls table alone lists them
import "../data-step/poll-rows.mjs";             // Every poll of the term as its own row, with its links
import "../data-step/latest.mjs";                // Other sites' averages, each pollster's latest poll, and the headline two-party vote
import "../data-step/flow-drift.mjs";            // How pollsters' own two-party figures drift from fixed preference flows, and what voters say when forced to choose
import "../data-step/primary-now.mjs";           // The current primary votes, and what each poll does to them
import "../data-step/group-model.mjs";           // The vote by group on the model
import "../data-step/party-makeup.mjs";          // Who makes up each party's vote, and whether that is changing
import "../data-step/issues-model.mjs";          // What matters to voters and which party they trust with it, on the model
import "../data-step/headline.mjs";              // Labor against One Nation, the headline readings, and the rows that show their working
import "../data-step/cycles.mjs";                // Events, and past terms lined up on the elections that opened them
import "../data-step/leader-model.mjs";          // Leader ratings on the model
import "../data-step/leader-groups.mjs";         // Leader ratings by group on the model
import "../data-step/economy.mjs";               // Confidence against past terms, and the inflation and growth series
import "../data-step/accuracy.mjs";              // How final polls have done against results, each pollster's lean, and past terms' two-party votes
import "../data-step/next-polls.mjs";            // Each pollster's publishing rhythm, for the next expected polls
import "../data-step/past-terms.mjs";            // The source rows of past terms, their newspaper coverage, and the vote charts' history
import "../data-step/public-opinion.mjs";        // The change log and the public opinion questions
import "../data-step/write-bundle.mjs";          // Writes the figures as one script the live build and the tests read, and the change log
import "../data-step/write-live.mjs";            // Writes the data the live site reads (assets/dawn-*.json)
import "../data-step/summary.mjs";               // Prints what the run made of the data

export { DEMOGRAPHIC_LOSS_RANKINGS } from "../data-step/group-model.mjs";
