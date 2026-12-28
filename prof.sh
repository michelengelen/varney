#!/bin/sh
# instructions and the functions that take most of them: sh prof.sh rows|tenth [lines] [--inclusive=yes]
blood build bench.$1 --release --symbols -o dist/prof 2>&1|tail -1; rm -f /tmp/cg.out; valgrind --tool=callgrind --callgrind-out-file=/tmp/cg.out dist/prof 2>&1 | grep Collected
callgrind_annotate $3 /tmp/cg.out 2>/dev/null | grep -E "^ *[0-9,]+ \(" | sed -E 's/blood\$//; s/\[.*//; s/_[0-9a-f]{20,}//; s/\$[0-9a-f]{20,}//' | head -${2:-32} | cut -c1-120
