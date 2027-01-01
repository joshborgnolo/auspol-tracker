# The agent factory's local gate (i247.yaml). People can keep using npm test.
#   make quick AREAS="map shell"   data check, build, the repo area and the areas named
#   make check                     everything
.PHONY: quick check
quick:
	@bash .build/factory-check.sh repo $(AREAS)
check:
	@bash .build/factory-check.sh
