#!/usr/bin/env bash
set -euo pipefail
tag=$1
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo 'Use vMAJOR.MINOR.PATCH' >&2; exit 1; }
version=$(sed -n 's/^Version: //p' control)
[[ ${version%-*} == "${tag#v}" ]] || { echo "Tag $tag does not match package $version" >&2; exit 1; }
