#pragma once
// Extracts ONLY the numeric/string #defines of the real config.h so the host test uses the real values.
// (config.h itself includes <time.h> and static consts; it is plain C++ and is included directly.)
#include "../config.h"
