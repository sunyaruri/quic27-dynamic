#!/bin/bash

# Set up the routing needed for the simulation.
/setup.sh

if [ "$ROLE" == "client" ]; then
    # Wait for the simulators to start up
    /wait-for-it.sh sim:57832 -s -t 30
    /wait-for-it.sh sim-1:57833 -s -t 30
fi

/bin/bash
