use std::num::FpCategory::Nan;

fn teile_gerundet(zaehler: i64, nenner: i64) -> i64 {
    if(zaehler > 0){
        (zaehler + nenner / 2) / nenner
    }else {
        (zaehler - nenner/2) /nenner
    }
}

fn netto_cent(menge_milli: i64, preis_cent: i64) -> i64{
    teile_gerundet(menge_milli * preis_cent, 1000)
}

fn ust_cent(netto_cent: i64, satz_prozent: i64)-> i64{
    teile_gerundet(netto_cent  * satz_prozent, 100)
}

#[cfg(test)]
mod tests{
    use super::*;

    #[test]
    fn netto_cent_test(){
        assert_eq!(netto_cent(1000, 150), 150);
        assert_eq!(netto_cent(250, 3010), 753);
        assert_eq!(netto_cent(-250, 3010), -753);
    }

    #[test]
    fn ust_cent_test(){
        assert_eq!(ust_cent(150, 19),29);
        assert_eq!(ust_cent(-150, 19),-29);
        assert_eq!(ust_cent(6400, 0),0);
    }

    #[test]
    fn teile_gerundet_test(){
        assert_eq!(teile_gerundet(5, 2), 3);
        assert_eq!(teile_gerundet(-5, 2), -3);
    }
}
