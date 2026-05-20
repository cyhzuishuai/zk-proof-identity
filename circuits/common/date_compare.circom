pragma circom 2.0.0;

include "../../node_modules/circomlib/circuits/comparators.circom";

// 证明 a <= b（YYYYMMDD 整数）
template DateLessEq() {
    signal input a;
    signal input b;

    component le = LessEqThan(32);
    le.in[0] <== a;
    le.in[1] <== b;
    le.out === 1;
}
