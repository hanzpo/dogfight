#!/bin/sh
set -eu
: >.notes/deltas.patch
while read -r f;do
   diff -u -L "a/$f" -L "b/$f" ".notes/base/$f" "$f" >>.notes/deltas.patch || [ "$?" = 1 ]
done < .notes/files
git apply --stat .notes/deltas.patch
